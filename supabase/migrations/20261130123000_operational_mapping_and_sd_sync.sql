-- Migration: Central de Mapeamento Operacional, Sincronização SD, Higienização de Contas e Motor Dinâmico DTC
-- Data: 2026-11-30
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- ============================================================================
-- 1. Evolução de public.profiles (status ativo/inativo, multi-equipes e mapeamento)
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS teams TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS mapping_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mapping_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles (is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_teams_gin ON public.profiles USING GIN (teams);

-- Sincroniza teams[] com team principal para perfis existentes
UPDATE public.profiles
SET teams = ARRAY[team]
WHERE (teams IS NULL OR cardinality(teams) = 0)
  AND team IS NOT NULL
  AND btrim(team) <> '';

-- Atualiza label oficial da equipe 'implementation' para 'Implantação BKO' mantendo slug
UPDATE public.teams
SET
  label = 'Implantação BKO',
  description = 'Back Office de Implantação (BKO)'
WHERE value = 'implementation';

-- Trigger para manter profiles.team (principal) e profiles.teams[] sempre coerentes
CREATE OR REPLACE FUNCTION public.trg_sync_profile_primary_team()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_clean_teams TEXT[];
BEGIN
  IF NEW.teams IS NOT NULL THEN
    SELECT COALESCE(array_agg(t ORDER BY ord), '{}'::text[])
    INTO v_clean_teams
    FROM (
      SELECT DISTINCT ON (btrim(val)) btrim(val) AS t, ord
      FROM unnest(NEW.teams) WITH ORDINALITY AS u(val, ord)
      WHERE val IS NOT NULL AND btrim(val) <> ''
      ORDER BY btrim(val), ord
    ) dedup;
    NEW.teams := v_clean_teams;
  ELSE
    NEW.teams := '{}'::text[];
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF cardinality(NEW.teams) > 0 THEN
      NEW.team := NEW.teams[1];
    ELSIF NEW.team IS NOT NULL AND btrim(NEW.team) <> '' THEN
      NEW.team := btrim(NEW.team);
      NEW.teams := ARRAY[NEW.team];
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: se teams[] mudou, team principal acompanha teams[1]
  IF NEW.teams IS DISTINCT FROM OLD.teams THEN
    IF cardinality(NEW.teams) > 0 THEN
      NEW.team := NEW.teams[1];
    ELSE
      NEW.team := NULL;
    END IF;
  ELSIF NEW.team IS DISTINCT FROM OLD.team THEN
    IF NEW.team IS NULL OR btrim(NEW.team) = '' THEN
      NEW.team := NULL;
      NEW.teams := '{}'::text[];
    ELSE
      NEW.team := btrim(NEW.team);
      NEW.teams := ARRAY[NEW.team] || array_remove(NEW.teams, NEW.team);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_primary_team ON public.profiles;
CREATE TRIGGER trg_sync_profile_primary_team
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_profile_primary_team();

-- Endurece proteção de campos privilegiados em public.profiles
CREATE OR REPLACE FUNCTION public.trg_protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.team IS DISTINCT FROM OLD.team
     OR NEW.teams IS DISTINCT FROM OLD.teams
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
     OR NEW.mapping_completed IS DISTINCT FROM OLD.mapping_completed
     OR NEW.mapping_notes IS DISTINCT FROM OLD.mapping_notes
  THEN
    IF COALESCE(auth.role(), '') = 'service_role'
      OR current_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin')
      OR public.has_permission(auth.uid(), 'users', 'edit')
      OR public.has_permission(auth.uid(), 'operational_mapping', 'manage')
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Sem permissao para alterar perfil de acesso ou mapeamento operacional.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- Permite também operational_mapping.manage atualizar profiles via RLS
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Update own profile or with users.edit permission'
  ) THEN
    DROP POLICY "Update own profile or with users.edit permission" ON public.profiles;
  END IF;

  CREATE POLICY "Update own profile or with users.edit permission"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (
      auth.uid() = id
      OR public.has_permission(auth.uid(), 'users', 'edit')
      OR public.has_permission(auth.uid(), 'operational_mapping', 'manage')
    )
    WITH CHECK (
      auth.uid() = id
      OR public.has_permission(auth.uid(), 'users', 'edit')
      OR public.has_permission(auth.uid(), 'operational_mapping', 'manage')
    );
END $$;

-- ============================================================================
-- 2. Tabelas Dinâmicas de Catálogo e Vínculos Operacionais
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.operational_systems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('orion', 'legacy')),
  family TEXT NOT NULL DEFAULT 'Orion',
  color_key TEXT NOT NULL DEFAULT 'slate',
  segment TEXT,
  display_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_operational_systems_category
  ON public.operational_systems (category, display_order);

CREATE TABLE IF NOT EXISTS public.operational_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  badge_color TEXT NOT NULL DEFAULT 'slate',
  is_leadership BOOLEAN NOT NULL DEFAULT FALSE,
  receives_dtc_transition BOOLEAN NOT NULL DEFAULT FALSE,
  dtc_bucket TEXT CHECK (dtc_bucket IS NULL OR dtc_bucket IN ('diretoria', 'produtos', 'pos_implantacao')),
  display_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_operational_roles_order
  ON public.operational_roles (display_order, name);

CREATE TABLE IF NOT EXISTS public.user_operational_roles (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.operational_roles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_user_operational_roles_role_id
  ON public.user_operational_roles (role_id);

CREATE TABLE IF NOT EXISTS public.user_operational_systems (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  system_id UUID NOT NULL REFERENCES public.operational_systems(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, system_id)
);

CREATE INDEX IF NOT EXISTS idx_user_operational_systems_system_id
  ON public.user_operational_systems (system_id);

-- ============================================================================
-- 3. RLS Estrita nas 4 Novas Tabelas (TO authenticated, zero TO public/anon)
-- ============================================================================
ALTER TABLE public.operational_systems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_operational_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_operational_systems ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.operational_systems FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.operational_roles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.user_operational_roles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.user_operational_systems FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.operational_systems TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.operational_roles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_operational_roles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_operational_systems TO authenticated, service_role;

DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'operational_systems',
    'operational_roles',
    'user_operational_roles',
    'user_operational_systems'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_select_authenticated" ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE POLICY "%s_select_authenticated" ON public.%I FOR SELECT TO authenticated USING (true)',
      v_table, v_table
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_insert_authorized" ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE POLICY "%s_insert_authorized" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_permission(auth.uid(), ''operational_mapping'', ''manage'') OR public.has_permission(auth.uid(), ''users'', ''edit''))',
      v_table, v_table
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_update_authorized" ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE POLICY "%s_update_authorized" ON public.%I FOR UPDATE TO authenticated USING (public.has_permission(auth.uid(), ''operational_mapping'', ''manage'') OR public.has_permission(auth.uid(), ''users'', ''edit'')) WITH CHECK (public.has_permission(auth.uid(), ''operational_mapping'', ''manage'') OR public.has_permission(auth.uid(), ''users'', ''edit''))',
      v_table, v_table
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_delete_authorized" ON public.%I', v_table, v_table);
    EXECUTE format(
      'CREATE POLICY "%s_delete_authorized" ON public.%I FOR DELETE TO authenticated USING (public.has_permission(auth.uid(), ''operational_mapping'', ''manage'') OR public.has_permission(auth.uid(), ''users'', ''edit''))',
      v_table, v_table
    );
  END LOOP;
END $$;

-- ============================================================================
-- 4. Permissões RBAC (operational_mapping)
-- ============================================================================
INSERT INTO public.app_permissions (resource, action, description)
VALUES
  ('operational_mapping', 'view', 'Visualizar central de mapeamento operacional'),
  ('operational_mapping', 'manage', 'Gerenciar vínculos operacionais, sistemas e papéis')
ON CONFLICT (resource, action) DO UPDATE
SET description = EXCLUDED.description;

-- Concede view + manage ao admin
INSERT INTO public.app_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.app_roles r
JOIN public.app_permissions p
  ON p.resource = 'operational_mapping'
 AND p.action IN ('view', 'manage')
WHERE r.name = 'admin'
ON CONFLICT DO NOTHING;

-- Concede view a perfis customizados que já possuem users:view
INSERT INTO public.app_role_permissions (role_id, permission_id)
SELECT DISTINCT rp.role_id, p_new.id
FROM public.app_role_permissions rp
JOIN public.app_permissions p_old ON p_old.id = rp.permission_id
JOIN public.app_permissions p_new
  ON p_new.resource = 'operational_mapping'
 AND p_new.action = 'view'
WHERE p_old.resource = 'users' AND p_old.action = 'view'
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 5. Seed dos Catálogos Iniciais (Sistemas Orion + Legados e Papéis Operacionais)
-- ============================================================================
INSERT INTO public.operational_systems (slug, name, category, family, color_key, segment, display_order)
VALUES
  -- Família Orion (Cores oficiais do Calendário)
  ('orion-tn', 'Orion TN', 'orion', 'Orion', 'orion_tn', 'Tabelionato de Notas', 10),
  ('orion-pro', 'Orion PRO', 'orion', 'Orion', 'orion_pro', 'Protesto de Títulos', 20),
  ('orion-reg', 'Orion REG', 'orion', 'Orion', 'orion_reg', 'Registro de Imóveis / TDPJ', 30),
  -- Família Legada Siplan
  ('siplan-tn', 'Siplan TN', 'legacy', 'Siplan', 'legacy_siplan', 'Tabelionato de Notas', 110),
  ('siplan-pro', 'SiplanPRO', 'legacy', 'Siplan', 'legacy_siplan', 'Protesto de Títulos', 120),
  ('siplan-rc', 'Siplan RC (WebRC)', 'legacy', 'Siplan', 'legacy_siplan', 'Registro Civil (RCPN)', 130),
  ('siplan-webri', 'Siplan WebRI', 'legacy', 'Siplan', 'legacy_siplan', 'Registro de Imóveis', 140),
  -- Família Legada Control-M
  ('cm-tabnot', 'CM TabNot', 'legacy', 'Control-M', 'legacy_cm', 'Tabelionato de Notas', 210),
  ('cm-prot', 'CM Prot', 'legacy', 'Control-M', 'legacy_cm', 'Protesto de Títulos', 220),
  ('cm-reg', 'CM REG', 'legacy', 'Control-M', 'legacy_cm', 'Registro de Imóveis', 230),
  ('cm-firmas', 'CM Firmas', 'legacy', 'Control-M', 'legacy_cm', 'Tabelionato de Notas', 240),
  -- Família Legada Global
  ('global-notas', 'Global Notas', 'legacy', 'Global', 'legacy_global', 'Tabelionato de Notas', 310),
  ('global-protesto', 'Global Protesto', 'legacy', 'Global', 'legacy_global', 'Protesto de Títulos', 320)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  family = EXCLUDED.family,
  color_key = EXCLUDED.color_key,
  segment = EXCLUDED.segment,
  display_order = EXCLUDED.display_order,
  updated_at = now();

INSERT INTO public.operational_roles (
  slug, name, description, badge_color, is_leadership, receives_dtc_transition, dtc_bucket, display_order
)
VALUES
  ('diretoria', 'Diretoria', 'Diretoria executiva e governança da Siplan', 'rose', TRUE, TRUE, 'diretoria', 10),
  ('product_manager', 'Product Manager', 'Gestão estratégica de produtos Orion', 'emerald', TRUE, TRUE, 'produtos', 20),
  ('produtos_dev', 'Produtos & Dev', 'Engenharia, produto e desenvolvimento', 'teal', FALSE, TRUE, 'produtos', 25),
  ('lider_tecnico', 'Líder Técnico', 'Liderança técnica e escalonamento especializado', 'amber', TRUE, FALSE, NULL, 30),
  ('pos_implantacao', 'Pós-Implantação', 'Acompanhamento de 2 semanas úteis após o Go-Live', 'violet', FALSE, TRUE, 'pos_implantacao', 40),
  ('analista_sd', 'Analista SD', 'Atendimento N1/N2 de Service Desk (Ellevo 0800)', 'sky', FALSE, FALSE, NULL, 50),
  ('implantacao_bko', 'Implantação BKO', 'Back Office de Implantação e gestão operacional', 'indigo', FALSE, FALSE, NULL, 60),
  ('implantador', 'Implantador', 'Implantação, homologação e treinamento em campo', 'blue', FALSE, FALSE, NULL, 65),
  ('modelos_tn', 'Modelos Orion TN', 'Confecção de minutas e modelos no Editor Orion TN', 'pink', FALSE, FALSE, NULL, 70),
  ('infra_ambiente', 'Infra & Ambiente', 'Análise de infraestrutura e preparação de servidores', 'cyan', FALSE, FALSE, NULL, 80),
  ('conversao', 'Conversão', 'Engenharia de migração e conversão de dados', 'purple', FALSE, FALSE, NULL, 90),
  ('cs_cx', 'CS/CX', 'Relacionamento, NPS e experiência do cliente', 'orange', FALSE, FALSE, NULL, 100),
  ('comercial', 'Comercial', 'Vendas, negociação e tratativa de bloqueios comerciais', 'lime', FALSE, FALSE, NULL, 110),
  ('epp', 'EPP', 'Escritório de Projetos e Processos', 'slate', FALSE, FALSE, NULL, 120)
ON CONFLICT (slug) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  badge_color = EXCLUDED.badge_color,
  is_leadership = EXCLUDED.is_leadership,
  receives_dtc_transition = EXCLUDED.receives_dtc_transition,
  dtc_bucket = EXCLUDED.dtc_bucket,
  display_order = EXCLUDED.display_order,
  updated_at = now();

-- ============================================================================
-- 6. Provisionamento Seguro de Ana Luiza e Diego Ortiz + Higienização de Inativos
-- ============================================================================
DO $$
DECLARE
  v_uid UUID;
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 6.1 Ana Luiza (ana.queiroz@siplan.com.br)
  SELECT id INTO v_uid FROM auth.users WHERE lower(email) = 'ana.queiroz@siplan.com.br' LIMIT 1;
  IF v_uid IS NULL THEN
    v_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change, phone_change, phone_change_token,
      email_change_token_current, email_change_confirm_status, reauthentication_token,
      raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous,
      created_at, updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      'ana.queiroz@siplan.com.br',
      extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
      v_now, '', '', '', '', '', '', '', 0, '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'Ana Luiza', 'team', 'sd', 'email_verified', true),
      FALSE,
      FALSE,
      v_now,
      v_now
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      v_uid,
      v_uid::text,
      'email',
      jsonb_build_object(
        'sub', v_uid::text,
        'email', 'ana.queiroz@siplan.com.br',
        'email_verified', true,
        'phone_verified', false
      ),
      v_now,
      v_now,
      v_now
    );
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, team, teams, is_active, mapping_completed)
  VALUES (v_uid, 'ana.queiroz@siplan.com.br', 'Ana Luiza', 'SD', 'sd', ARRAY['sd'], TRUE, TRUE)
  ON CONFLICT (id) DO UPDATE
  SET
    full_name = 'Ana Luiza',
    email = 'ana.queiroz@siplan.com.br',
    role = 'SD',
    team = 'sd',
    teams = ARRAY['sd'],
    is_active = TRUE,
    deactivated_at = NULL,
    mapping_completed = TRUE;

  -- 6.2 Diego Ortiz (diego.ortiz@siplan.com.br)
  v_uid := NULL;
  SELECT id INTO v_uid FROM auth.users WHERE lower(email) = 'diego.ortiz@siplan.com.br' LIMIT 1;
  IF v_uid IS NULL THEN
    v_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change, phone_change, phone_change_token,
      email_change_token_current, email_change_confirm_status, reauthentication_token,
      raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous,
      created_at, updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      'diego.ortiz@siplan.com.br',
      extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
      v_now, '', '', '', '', '', '', '', 0, '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'Diego Ortiz', 'team', 'produtos-desenvolvimento', 'email_verified', true),
      FALSE,
      FALSE,
      v_now,
      v_now
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, provider, identity_data,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      v_uid,
      v_uid::text,
      'email',
      jsonb_build_object(
        'sub', v_uid::text,
        'email', 'diego.ortiz@siplan.com.br',
        'email_verified', true,
        'phone_verified', false
      ),
      v_now,
      v_now,
      v_now
    );
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, team, teams, is_active, mapping_completed)
  VALUES (
    v_uid,
    'diego.ortiz@siplan.com.br',
    'Diego Ortiz',
    'Produtos',
    'produtos-desenvolvimento',
    ARRAY['produtos-desenvolvimento'],
    TRUE,
    TRUE
  )
  ON CONFLICT (id) DO UPDATE
  SET
    full_name = 'Diego Ortiz',
    email = 'diego.ortiz@siplan.com.br',
    role = 'Produtos',
    team = 'produtos-desenvolvimento',
    teams = ARRAY['produtos-desenvolvimento'],
    is_active = TRUE,
    deactivated_at = NULL,
    mapping_completed = TRUE;
END $$;

-- 6.3 Desativação real e bloqueio no Auth dos 9 ex-colaboradores confirmados
UPDATE public.profiles
SET
  is_active = FALSE,
  deactivated_at = COALESCE(deactivated_at, now()),
  role = 'Sem acesso'
WHERE lower(email) IN (
  'alana.silva@siplan.com.br',
  'fernando.mariotto@siplan.com.br',
  'marcelo.santos@siplan.com.br',
  'mateus.jorge@siplan.com.br',
  'reginaldo.almeida@siplan.com.br',
  'manolo.forli@siplan.com.br',
  'hugo.santariosi@siplan.com.br',
  'bruno.santos@siplan.com.br',
  'eduardo.silva@siplan.com.br'
);

UPDATE auth.users
SET banned_until = '2099-12-31 23:59:59+00'::timestamptz
WHERE lower(email) IN (
  'alana.silva@siplan.com.br',
  'fernando.mariotto@siplan.com.br',
  'marcelo.santos@siplan.com.br',
  'mateus.jorge@siplan.com.br',
  'reginaldo.almeida@siplan.com.br',
  'manolo.forli@siplan.com.br',
  'hugo.santariosi@siplan.com.br',
  'bruno.santos@siplan.com.br',
  'eduardo.silva@siplan.com.br'
);

UPDATE public.team_members
SET active = FALSE
WHERE lower(email) IN (
  'alana.silva@siplan.com.br',
  'fernando.mariotto@siplan.com.br',
  'marcelo.santos@siplan.com.br',
  'mateus.jorge@siplan.com.br',
  'reginaldo.almeida@siplan.com.br',
  'manolo.forli@siplan.com.br',
  'hugo.santariosi@siplan.com.br',
  'bruno.santos@siplan.com.br',
  'eduardo.silva@siplan.com.br'
);

-- Limpa vínculos operacionais de contas desativadas
DELETE FROM public.user_operational_roles
WHERE user_id IN (SELECT id FROM public.profiles WHERE is_active = FALSE);

DELETE FROM public.user_operational_systems
WHERE user_id IN (SELECT id FROM public.profiles WHERE is_active = FALSE);

-- ============================================================================
-- 7. Seed Oficial: 23 Colaboradores Ativos de SD + Ajustes Nominais Confirmados
-- ============================================================================
DO $$
DECLARE
  v_rec RECORD;
  v_user_id UUID;
BEGIN
  FOR v_rec IN
    SELECT * FROM (
      VALUES
        -- === 23 COLABORADORES ATIVOS DO SERVICE DESK (Planilha Atualizada) ===
        ('ana.queiroz@siplan.com.br',        ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-reg']),
        ('breno.valentim@siplan.com.br',     ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd'],                       ARRAY['siplan-webri']),
        ('carlos.neves@siplan.com.br',       ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd', 'pos_implantacao'],    ARRAY['orion-tn', 'cm-tabnot']),
        ('carlos.silva@siplan.com.br',       ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd', 'pos_implantacao'],    ARRAY['orion-tn']),
        ('eduardo.souza@siplan.com.br',      ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['siplan-pro']),
        ('gabriel.oliveira@siplan.com.br',   ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['cm-prot']),
        ('gabriel.paiva@siplan.com.br',      ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-tn']),
        ('herick.mesquita@siplan.com.br',    ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['siplan-tn', 'siplan-rc']),
        ('jean.berg@siplan.com.br',          ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-pro']),
        ('luciano.ayello@siplan.com.br',     ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['cm-tabnot']),
        ('luiz.lucente@siplan.com.br',       ARRAY['sd'],                         ARRAY['analista_sd', 'pos_implantacao'],                     ARRAY['orion-reg', 'cm-reg', 'siplan-webri']),
        ('marcos.fernandes@siplan.com.br',   ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd', 'pos_implantacao'],    ARRAY['orion-pro', 'cm-prot']),
        ('maria.pollonio@siplan.com.br',     ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['cm-prot']),
        ('matheus.braga@siplan.com.br',      ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['siplan-tn', 'siplan-rc']),
        ('otavio.nascimento@siplan.com.br',  ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-tn']),
        ('pedro.jovanelli@siplan.com.br',    ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['siplan-webri']),
        ('rafael.thomaz@siplan.com.br',      ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-pro']),
        ('rodrigo.tozeti@siplan.com.br',     ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['cm-tabnot']),
        ('romario.lima@siplan.com.br',       ARRAY['sd'],                         ARRAY['analista_sd', 'pos_implantacao'],                     ARRAY['orion-reg', 'cm-reg']),
        ('tiago.fanti@siplan.com.br',        ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd', 'pos_implantacao'],    ARRAY['orion-pro', 'siplan-pro']),
        ('vinicius.correa@siplan.com.br',    ARRAY['sd'],                         ARRAY['lider_tecnico', 'analista_sd'],                       ARRAY['siplan-tn', 'siplan-rc']),
        ('vinicius.sebastiao@siplan.com.br', ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['orion-tn']),
        ('wagner.souza@siplan.com.br',       ARRAY['sd'],                         ARRAY['analista_sd'],                                        ARRAY['cm-reg']),

        -- === AJUSTES NOMINAIS CONFIRMADOS PELO ADMIN (Multi-Equipes / Diretoria / EPP / Produtos) ===
        ('priscila.werner@siplan.com.br',    ARRAY['EPP'],                        ARRAY['epp'],                                                ARRAY[]::text[]),
        ('vinicius.morais@siplan.com.br',    ARRAY['EPP'],                        ARRAY['epp'],                                                ARRAY[]::text[]),
        ('luiz.werner@siplan.com.br',        ARRAY['management'],                 ARRAY['diretoria'],                                          ARRAY['orion-tn', 'orion-pro', 'orion-reg']),
        ('marcos.ortiz@siplan.com.br',       ARRAY['management'],                 ARRAY['diretoria'],                                          ARRAY['orion-tn', 'orion-pro', 'orion-reg']),
        ('marcus.vinicius@siplan.com.br',    ARRAY['implementation'],             ARRAY['implantacao_bko'],                                    ARRAY['orion-tn', 'orion-pro', 'orion-reg']),
        ('bruno.fernandes@siplan.com.br',    ARRAY['implementation','infra','sd'],ARRAY['implantacao_bko','infra_ambiente','modelos_tn','analista_sd'], ARRAY['orion-tn', 'orion-pro', 'orion-reg']),
        ('erik.marques@siplan.com.br',       ARRAY['implementation','sd'],        ARRAY['implantacao_bko','modelos_tn','pos_implantacao','analista_sd'], ARRAY['orion-tn']),
        ('diego.ortiz@siplan.com.br',        ARRAY['produtos-desenvolvimento'],   ARRAY['product_manager'],                                    ARRAY['orion-tn', 'orion-pro', 'orion-reg'])
    ) AS t(email, teams, role_slugs, system_slugs)
  LOOP
    SELECT id INTO v_user_id
    FROM public.profiles
    WHERE lower(email) = lower(v_rec.email)
    LIMIT 1;

    IF v_user_id IS NOT NULL THEN
      UPDATE public.profiles
      SET
        teams = v_rec.teams,
        team = v_rec.teams[1],
        is_active = TRUE,
        mapping_completed = TRUE
      WHERE id = v_user_id;

      DELETE FROM public.user_operational_roles WHERE user_id = v_user_id;
      INSERT INTO public.user_operational_roles (user_id, role_id)
      SELECT v_user_id, r.id
      FROM public.operational_roles r
      WHERE r.slug = ANY(v_rec.role_slugs)
      ON CONFLICT DO NOTHING;

      DELETE FROM public.user_operational_systems WHERE user_id = v_user_id;
      INSERT INTO public.user_operational_systems (user_id, system_id, is_primary)
      SELECT
        v_user_id,
        s.id,
        (s.slug = v_rec.system_slugs[1])
      FROM public.operational_systems s
      WHERE s.slug = ANY(v_rec.system_slugs)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 8. RPC Dinâmica de Resolução de Destinatários por Sistema + Motor DTC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_operational_recipients_for_system(p_system_type TEXT)
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  email TEXT,
  bucket TEXT,
  role_names TEXT[],
  system_names TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  v_norm TEXT;
  v_target_slug TEXT;
BEGIN
  v_norm := lower(COALESCE(p_system_type, ''));

  IF v_norm LIKE '%orion%' AND (v_norm LIKE '%reg%' OR v_norm LIKE '%registro%') AND v_norm NOT LIKE '%ged%' THEN
    v_target_slug := 'orion-reg';
  ELSIF v_norm LIKE '%orion%' AND (v_norm LIKE '%pro%' OR v_norm LIKE '%protesto%') THEN
    v_target_slug := 'orion-pro';
  ELSIF (v_norm LIKE '%orion%' AND (v_norm LIKE '%tn%' OR v_norm LIKE '%notas%')) OR v_norm LIKE '%modelos%tn%' THEN
    v_target_slug := 'orion-tn';
  ELSE
    SELECT s.slug INTO v_target_slug
    FROM public.operational_systems s
    WHERE lower(s.name) = lower(btrim(COALESCE(p_system_type, '')))
       OR lower(s.slug) = lower(btrim(COALESCE(p_system_type, '')))
    LIMIT 1;
  END IF;

  RETURN QUERY
  WITH active_profiles AS (
    SELECT p.id, p.full_name, p.email
    FROM public.profiles p
    WHERE p.is_active = TRUE
      AND COALESCE(p.role, '') <> 'Sem acesso'
      AND p.email IS NOT NULL
      AND btrim(p.email) <> ''
  ),
  user_roles_agg AS (
    SELECT
      uor.user_id,
      array_agg(DISTINCT r.name ORDER BY r.name) AS role_names,
      array_agg(DISTINCT r.slug) AS role_slugs,
      array_agg(DISTINCT r.dtc_bucket) FILTER (WHERE r.dtc_bucket IS NOT NULL AND r.receives_dtc_transition) AS dtc_buckets
    FROM public.user_operational_roles uor
    JOIN public.operational_roles r ON r.id = uor.role_id AND r.is_active = TRUE
    GROUP BY uor.user_id
  ),
  user_systems_agg AS (
    SELECT
      uos.user_id,
      array_agg(DISTINCT s.name ORDER BY s.name) AS system_names,
      array_agg(DISTINCT s.slug) AS system_slugs
    FROM public.user_operational_systems uos
    JOIN public.operational_systems s ON s.id = uos.system_id AND s.is_active = TRUE
    GROUP BY uos.user_id
  ),
  bucketed AS (
    -- Diretoria (recebe de todos os sistemas Orion)
    SELECT ap.id, ap.full_name, ap.email, 'diretoria'::text AS bucket, ura.role_names, COALESCE(usa.system_names, '{}'::text[]) AS system_names
    FROM active_profiles ap
    JOIN user_roles_agg ura ON ura.user_id = ap.id
    LEFT JOIN user_systems_agg usa ON usa.user_id = ap.id
    WHERE 'diretoria' = ANY(COALESCE(ura.dtc_buckets, '{}'::text[]))

    UNION ALL

    -- Produtos (PM / Dev) vinculados ao sistema
    SELECT ap.id, ap.full_name, ap.email, 'produtos'::text AS bucket, ura.role_names, COALESCE(usa.system_names, '{}'::text[]) AS system_names
    FROM active_profiles ap
    JOIN user_roles_agg ura ON ura.user_id = ap.id
    JOIN user_systems_agg usa ON usa.user_id = ap.id
    WHERE 'produtos' = ANY(COALESCE(ura.dtc_buckets, '{}'::text[]))
      AND v_target_slug IS NOT NULL
      AND v_target_slug = ANY(usa.system_slugs)

    UNION ALL

    -- Pós-Implantação vinculados ao sistema
    SELECT ap.id, ap.full_name, ap.email, 'pos_implantacao'::text AS bucket, ura.role_names, COALESCE(usa.system_names, '{}'::text[]) AS system_names
    FROM active_profiles ap
    JOIN user_roles_agg ura ON ura.user_id = ap.id
    JOIN user_systems_agg usa ON usa.user_id = ap.id
    WHERE 'pos_implantacao' = ANY(COALESCE(ura.dtc_buckets, '{}'::text[]))
      AND v_target_slug IS NOT NULL
      AND v_target_slug = ANY(usa.system_slugs)

    UNION ALL

    -- Liderança Técnica vinculada ao sistema
    SELECT ap.id, ap.full_name, ap.email, 'lideranca_tecnica'::text AS bucket, ura.role_names, COALESCE(usa.system_names, '{}'::text[]) AS system_names
    FROM active_profiles ap
    JOIN user_roles_agg ura ON ura.user_id = ap.id
    JOIN user_systems_agg usa ON usa.user_id = ap.id
    WHERE 'lider_tecnico' = ANY(ura.role_slugs)
      AND v_target_slug IS NOT NULL
      AND v_target_slug = ANY(usa.system_slugs)

    UNION ALL

    -- Analistas SD vinculados ao sistema
    SELECT ap.id, ap.full_name, ap.email, 'sd'::text AS bucket, ura.role_names, COALESCE(usa.system_names, '{}'::text[]) AS system_names
    FROM active_profiles ap
    JOIN user_roles_agg ura ON ura.user_id = ap.id
    JOIN user_systems_agg usa ON usa.user_id = ap.id
    WHERE 'analista_sd' = ANY(ura.role_slugs)
      AND v_target_slug IS NOT NULL
      AND v_target_slug = ANY(usa.system_slugs)
  )
  SELECT b.id, b.full_name, b.email, b.bucket, b.role_names, b.system_names
  FROM bucketed b
  ORDER BY
    CASE b.bucket
      WHEN 'diretoria' THEN 1
      WHEN 'produtos' THEN 2
      WHEN 'pos_implantacao' THEN 3
      WHEN 'lideranca_tecnica' THEN 4
      WHEN 'sd' THEN 5
      ELSE 9
    END,
    b.full_name;
END;
$$;

REVOKE ALL ON FUNCTION public.get_operational_recipients_for_system(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_operational_recipients_for_system(TEXT) TO authenticated, service_role;

-- Atualiza trigger do DTC para resolver destinatários dinamicamente pelo Mapeamento Operacional
CREATE OR REPLACE FUNCTION public.fn_handle_knowledge_transition_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_project RECORD;
  v_recipients TEXT[];
  v_recipients_by_bucket JSONB;
  v_payload JSONB;
BEGIN
  NEW.updated_at := now();

  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed') THEN
    IF OLD.email_dispatched_at IS NOT NULL
       OR OLD.email_dispatch_done = TRUE
       OR NEW.email_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.automation_dispatches ad
        WHERE ad.project_id = NEW.project_id
          AND ad.automation_type = 'transicao_conhecimento_concluida'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.email_dispatched_at := COALESCE(OLD.email_dispatched_at, NEW.email_dispatched_at, now());
      NEW.email_dispatch_done := TRUE;
      NEW.email_dispatched_by := COALESCE(OLD.email_dispatched_by, NEW.email_dispatched_by, 'Sistema');
      RETURN NEW;
    END IF;

    NEW.email_dispatched_at := now();
    NEW.email_dispatch_done := TRUE;
    NEW.email_dispatched_by := COALESCE(NULLIF(TRIM(NEW.email_dispatched_by), ''), 'Sistema');

    SELECT p.id, p.client_name, p.system_type, p.ticket_number
      INTO v_project
    FROM public.projects p
    WHERE p.id = NEW.project_id;

    -- Resolve dinamicamente Diretoria + Produtos do sistema + Pós-Implantação do sistema (apenas ativos)
    SELECT
      COALESCE(array_agg(DISTINCT r.email ORDER BY r.email), '{}'::text[]),
      jsonb_build_object(
        'diretoria', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'diretoria'), '[]'::jsonb),
        'produtos', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'produtos'), '[]'::jsonb),
        'pos_implantacao', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'pos_implantacao'), '[]'::jsonb)
      )
    INTO v_recipients, v_recipients_by_bucket
    FROM public.get_operational_recipients_for_system(v_project.system_type) r
    WHERE r.bucket IN ('diretoria', 'produtos', 'pos_implantacao');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id,
        client_name,
        system_type,
        ticket_number,
        automation_type,
        dispatched_at,
        dispatched_by,
        recipients,
        metadata
      ) VALUES (
        NEW.project_id,
        COALESCE(v_project.client_name, 'Cliente'),
        COALESCE(v_project.system_type, 'Sistema'),
        COALESCE(v_project.ticket_number, ''),
        'transicao_conhecimento_concluida',
        now(),
        NEW.email_dispatched_by,
        COALESCE(v_recipients, '{}'::text[]),
        jsonb_build_object(
          'transition_id', NEW.id,
          'pdf_storage_path', NEW.pdf_storage_path,
          'html_storage_path', NEW.html_storage_path,
          'recipients_by_bucket', COALESCE(v_recipients_by_bucket, '{}'::jsonb)
        )
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao registrar auditoria de transicao_conhecimento_concluida: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'project_knowledge_transitions',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'project', jsonb_build_object(
        'id', v_project.id,
        'client_name', v_project.client_name,
        'system_type', v_project.system_type,
        'ticket_number', v_project.ticket_number
      ),
      'recipients', COALESCE(to_jsonb(v_recipients), '[]'::jsonb),
      'recipients_by_bucket', COALESCE(v_recipients_by_bucket, '{}'::jsonb)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook transicao-concluida: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- ============================================================================
-- 9. Notificação de Novidade (Changelog)
-- ============================================================================
INSERT INTO public.notifications (
  category,
  type,
  permission_resource,
  title,
  message,
  action_url
)
SELECT
  'changelog',
  'release_screen',
  'operational_mapping',
  'Nova Central de Mapeamento Operacional e Identidade de Perfis',
  'Vincule colaboradores a múltiplas equipes, papéis operacionais (Líder Técnico, Pós-Implantação, Analista SD, Product Manager, Diretoria) e sistemas Orion e Legados, com simulador de destinatários para automações e badges dinâmicas no perfil do usuário.',
  '/admin/mapeamento'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications n
  WHERE n.category = 'changelog'
    AND n.type = 'release_screen'
    AND n.permission_resource = 'operational_mapping'
    AND n.action_url = '/admin/mapeamento'
);

-- ============================================================================
-- 10. RPC Segura para Ativar / Desativar Colaborador (com bloqueio real no Auth)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_user_active_status(
  p_user_id UUID,
  p_is_active BOOLEAN,
  p_restore_role TEXT DEFAULT 'user'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_profile RECORD;
  v_next_role TEXT;
BEGIN
  IF v_caller_id IS NULL OR NOT (
    public.has_permission(v_caller_id, 'users', 'edit')
    OR public.has_permission(v_caller_id, 'operational_mapping', 'manage')
  ) THEN
    RAISE EXCEPTION 'Sem permissão para ativar ou desativar usuários.'
      USING ERRCODE = '42501';
  END IF;

  IF v_caller_id = p_user_id AND NOT p_is_active THEN
    RAISE EXCEPTION 'Você não pode desativar sua própria conta.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id, email, full_name, role
    INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Usuário não encontrado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_is_active THEN
    v_next_role := COALESCE(
      NULLIF(NULLIF(btrim(COALESCE(p_restore_role, '')), ''), 'Sem acesso'),
      NULLIF(NULLIF(btrim(COALESCE(v_profile.role, '')), ''), 'Sem acesso'),
      'user'
    );
  ELSE
    v_next_role := 'Sem acesso';
  END IF;

  UPDATE auth.users
  SET
    banned_until = CASE
      WHEN p_is_active THEN NULL
      ELSE '2099-12-31 23:59:59+00'::timestamptz
    END,
    updated_at = now()
  WHERE id = p_user_id;

  UPDATE public.profiles
  SET
    is_active = p_is_active,
    deactivated_at = CASE WHEN p_is_active THEN NULL ELSE now() END,
    role = v_next_role
  WHERE id = p_user_id;

  IF v_profile.email IS NOT NULL AND btrim(v_profile.email) <> '' THEN
    UPDATE public.team_members
    SET active = p_is_active
    WHERE lower(email) = lower(v_profile.email);
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'user_id', p_user_id,
    'is_active', p_is_active,
    'role', v_next_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_active_status(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_active_status(UUID, BOOLEAN, TEXT) TO authenticated, service_role;
