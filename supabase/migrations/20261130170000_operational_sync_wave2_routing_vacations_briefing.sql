-- Migration: Sincronização Operacional Fase 2 (Motor de Regras de Disparo, Triggers Dinâmicos, Férias Universais e Briefing do Copiloto)
-- Data: 2026-11-30
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- ============================================================================
-- 1. Tabela public.notification_routing_rules (Motor Visual de Regras de Disparo)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notification_routing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  event_label TEXT NOT NULL,
  description TEXT,
  stage TEXT NOT NULL DEFAULT 'general',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  filter_by_project_system BOOLEAN NOT NULL DEFAULT FALSE,
  inapp_role_slugs TEXT[] NOT NULL DEFAULT '{}'::text[],
  inapp_teams TEXT[] NOT NULL DEFAULT '{}'::text[],
  email_to_role_slugs TEXT[] NOT NULL DEFAULT '{}'::text[],
  email_cc_role_slugs TEXT[] NOT NULL DEFAULT '{}'::text[],
  include_project_implementer BOOLEAN NOT NULL DEFAULT FALSE,
  include_stage_responsible BOOLEAN NOT NULL DEFAULT FALSE,
  include_admins_inapp BOOLEAN NOT NULL DEFAULT TRUE,
  extra_emails TEXT[] NOT NULL DEFAULT '{}'::text[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_notification_routing_rules_stage
  ON public.notification_routing_rules (stage);

ALTER TABLE public.notification_routing_rules ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notification_routing_rules'
      AND policyname = 'Authenticated users can read notification routing rules'
  ) THEN
    CREATE POLICY "Authenticated users can read notification routing rules"
      ON public.notification_routing_rules
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notification_routing_rules'
      AND policyname = 'Managers can insert notification routing rules'
  ) THEN
    CREATE POLICY "Managers can insert notification routing rules"
      ON public.notification_routing_rules
      FOR INSERT
      TO authenticated
      WITH CHECK (
        public.has_permission(auth.uid(), 'admin_notifications', 'manage')
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = TRUE
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notification_routing_rules'
      AND policyname = 'Managers can update notification routing rules'
  ) THEN
    CREATE POLICY "Managers can update notification routing rules"
      ON public.notification_routing_rules
      FOR UPDATE
      TO authenticated
      USING (
        public.has_permission(auth.uid(), 'admin_notifications', 'manage')
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = TRUE
        )
      )
      WITH CHECK (
        public.has_permission(auth.uid(), 'admin_notifications', 'manage')
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = TRUE
        )
      );
  END IF;
END $$;

-- Seed inicial dos 9 eventos oficiais de ciclo de vida
INSERT INTO public.notification_routing_rules (
  event_key,
  event_label,
  description,
  stage,
  is_active,
  filter_by_project_system,
  inapp_role_slugs,
  inapp_teams,
  email_to_role_slugs,
  email_cc_role_slugs,
  include_project_implementer,
  include_stage_responsible,
  include_admins_inapp,
  extra_emails
) VALUES
  (
    'infra_started',
    '1. Infraestrutura Iniciada / Disparada',
    'Disparo inicial para coleta e análise de infraestrutura quando a Etapa 1 entra em andamento.',
    'infra',
    TRUE,
    FALSE,
    ARRAY['infra_ambiente'],
    ARRAY['infra'],
    ARRAY['infra_ambiente'],
    ARRAY['gestao_bko'],
    TRUE,
    FALSE,
    TRUE,
    '{}'::text[]
  ),
  (
    'infra_public_submitted',
    '1. Análise de Infra Concluída / Formulário Recebido',
    'Notificação operacional quando a análise de infraestrutura é concluída ou recebida.',
    'infra',
    TRUE,
    FALSE,
    ARRAY['infra_ambiente'],
    '{}'::text[],
    ARRAY['infra_ambiente'],
    ARRAY['gestao_bko'],
    TRUE,
    TRUE,
    TRUE,
    '{}'::text[]
  ),
  (
    'infra_blocked',
    '1. Infraestrutura Bloqueada',
    'Alerta urgente quando a etapa de infraestrutura apresenta impedimento técnico.',
    'infra',
    TRUE,
    FALSE,
    ARRAY['infra_ambiente', 'gestao_bko'],
    '{}'::text[],
    ARRAY['infra_ambiente', 'gestao_bko'],
    '{}'::text[],
    TRUE,
    TRUE,
    TRUE,
    '{}'::text[]
  ),
  (
    'adherence_started',
    '2. Análise de Aderência Iniciada',
    'Disparo automático quando a Etapa 2 (Aderência) inicia pela primeira vez.',
    'adherence',
    TRUE,
    TRUE,
    ARRAY['implantador', 'gestao_bko'],
    '{}'::text[],
    ARRAY['pm_produtos', 'dev_produtos'],
    ARRAY['gestao_bko', 'diretoria'],
    TRUE,
    TRUE,
    TRUE,
    '{}'::text[]
  ),
  (
    'conversion_started',
    '3. Enviado para Fila de Conversão',
    'Disparo exclusivo para a equipe de Conversão e BKO quando a Etapa 3 entra em andamento (sem SD).',
    'conversion',
    TRUE,
    FALSE,
    ARRAY['conversao'],
    ARRAY['conversion'],
    ARRAY['conversao'],
    ARRAY['gestao_bko'],
    TRUE,
    FALSE,
    TRUE,
    '{}'::text[]
  ),
  (
    'environment_started',
    '4. Preparação de Ambiente Liberada',
    'Acionamento da equipe de Infra & Ambiente quando a Etapa 4 é iniciada.',
    'environment',
    TRUE,
    FALSE,
    ARRAY['infra_ambiente'],
    ARRAY['infra'],
    ARRAY['infra_ambiente'],
    ARRAY['gestao_bko'],
    TRUE,
    FALSE,
    TRUE,
    '{}'::text[]
  ),
  (
    'environment_completed',
    '4. Ambiente Concluído e Liberado',
    'Handover automático avisando o implantador da Fase 1 e BKO que os acessos estão prontos.',
    'environment',
    TRUE,
    TRUE,
    ARRAY['gestao_bko'],
    '{}'::text[],
    ARRAY['gestao_bko'],
    '{}'::text[],
    TRUE,
    TRUE,
    TRUE,
    '{}'::text[]
  ),
  (
    'post_started',
    '6/7. Entrada em Pós-Implantação',
    'Notifica Pós-Implantação e Líder Técnico do sistema Orion para abertura do grupo de WhatsApp das 2 semanas úteis.',
    'post',
    TRUE,
    TRUE,
    ARRAY['pos_implantacao', 'lider_tecnico'],
    '{}'::text[],
    ARRAY['pos_implantacao', 'lider_tecnico'],
    ARRAY['cs_cx', 'gestao_bko'],
    TRUE,
    TRUE,
    TRUE,
    '{}'::text[]
  ),
  (
    'dtc_completed',
    'Transição de Conhecimento (DTC) Concluída',
    'Disparo oficial do documento de transição ao encerrar a implantação para Diretoria, Produtos e Pós-Implantação do sistema.',
    'post',
    TRUE,
    TRUE,
    ARRAY['pos_implantacao', 'lider_tecnico', 'pm_produtos'],
    '{}'::text[],
    ARRAY['diretoria', 'pm_produtos', 'dev_produtos', 'pos_implantacao'],
    ARRAY['lider_tecnico', 'gestao_bko'],
    TRUE,
    FALSE,
    TRUE,
    '{}'::text[]
  )
ON CONFLICT (event_key) DO UPDATE SET
  event_label = EXCLUDED.event_label,
  description = EXCLUDED.description,
  stage = EXCLUDED.stage;

-- ============================================================================
-- 2. Evolução Universal de public.implantador_vacations (qualquer colaborador ativo)
-- ============================================================================
ALTER TABLE public.implantador_vacations
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS role_label TEXT;

CREATE INDEX IF NOT EXISTS idx_implantador_vacations_user_id
  ON public.implantador_vacations (user_id);

UPDATE public.implantador_vacations iv
SET user_id = p.id
FROM public.profiles p
WHERE iv.user_id IS NULL
  AND p.is_active = TRUE
  AND lower(btrim(iv.implantador_name)) = lower(btrim(p.full_name));

-- ============================================================================
-- 3. RPC public.resolve_event_routing_recipients
-- ============================================================================
CREATE OR REPLACE FUNCTION public.resolve_event_routing_recipients(
  p_event_key TEXT,
  p_project_id UUID DEFAULT NULL,
  p_system_type TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_rule RECORD;
  v_project RECORD;
  v_effective_system TEXT;
  v_system_slug TEXT;
  v_system_scoped_roles TEXT[] := ARRAY[
    'pos_implantacao',
    'lider_tecnico',
    'analista_sd',
    'pm_produtos',
    'dev_produtos',
    'implantador'
  ];
  v_inapp_user_ids UUID[];
  v_inapp_users JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
BEGIN
  SELECT * INTO v_rule
  FROM public.notification_routing_rules
  WHERE event_key = p_event_key
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'is_active', FALSE,
      'event_key', p_event_key,
      'system_type', p_system_type,
      'system_slug', NULL,
      'inapp_user_ids', '[]'::jsonb,
      'inapp_users', '[]'::jsonb,
      'to_emails', '[]'::jsonb,
      'cc_emails', '[]'::jsonb,
      'all_emails', '[]'::jsonb
    );
  END IF;

  IF p_project_id IS NOT NULL THEN
    SELECT
      p.id,
      p.system_type,
      p.project_leader,
      p.implementation_responsible,
      p.implementation_responsible_id,
      p.implementation_phase1->>'responsible' AS phase1_responsible,
      p.infra_responsible,
      p.adherence_responsible,
      p.conversion_responsible,
      p.environment_responsible,
      p.post_responsible
    INTO v_project
    FROM public.projects p
    WHERE p.id = p_project_id
    LIMIT 1;
  END IF;

  v_effective_system := COALESCE(NULLIF(btrim(p_system_type), ''), v_project.system_type);

  IF v_effective_system IS NOT NULL THEN
    IF v_effective_system ILIKE '%Orion TN%' OR v_effective_system ILIKE '%Modelos TN%' OR v_effective_system ILIKE '%Tabnot%' THEN
      v_system_slug := 'orion-tn';
    ELSIF v_effective_system ILIKE '%Orion PRO%' OR v_effective_system ILIKE '%Protesto%' THEN
      v_system_slug := 'orion-pro';
    ELSIF v_effective_system ILIKE '%Orion REG%' OR v_effective_system ILIKE '%REG%' THEN
      v_system_slug := 'orion-reg';
    ELSE
      SELECT s.slug INTO v_system_slug
      FROM public.operational_systems s
      WHERE s.is_active = TRUE
        AND (lower(s.slug) = lower(btrim(v_effective_system)) OR lower(s.name) = lower(btrim(v_effective_system)))
      LIMIT 1;
    END IF;
  END IF;

  WITH active_profiles AS (
    SELECT p.id, p.full_name, p.email, p.role, p.team, COALESCE(p.teams, '{}'::text[]) AS teams
    FROM public.profiles p
    WHERE p.is_active = TRUE
      AND p.email IS NOT NULL
      AND btrim(p.email) <> ''
  ),
  active_vacations AS (
    SELECT DISTINCT iv.user_id, lower(btrim(iv.implantador_name)) AS name_norm
    FROM public.implantador_vacations iv
    WHERE CURRENT_DATE BETWEEN iv.start_date AND iv.end_date
  ),
  user_roles AS (
    SELECT uor.user_id, array_agg(DISTINCT r.slug) AS role_slugs
    FROM public.user_operational_roles uor
    JOIN public.operational_roles r ON r.id = uor.role_id AND r.is_active = TRUE
    GROUP BY uor.user_id
  ),
  user_systems AS (
    SELECT uos.user_id, array_agg(DISTINCT s.slug) AS system_slugs
    FROM public.user_operational_systems uos
    JOIN public.operational_systems s ON s.id = uos.system_id AND s.is_active = TRUE
    GROUP BY uos.user_id
  ),
  matched_inapp AS (
    -- Papéis operacionais no Sino
    SELECT ap.id, ap.full_name, ap.email, 'Papel operacional'::text AS reason
    FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1
      FROM unnest(COALESCE(v_rule.inapp_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )

    UNION ALL

    -- Equipes no Sino
    SELECT ap.id, ap.full_name, ap.email, 'Equipe'::text AS reason
    FROM active_profiles ap
    WHERE cardinality(COALESCE(v_rule.inapp_teams, '{}'::text[])) > 0
      AND (
        ap.team = ANY(v_rule.inapp_teams)
        OR ap.teams && v_rule.inapp_teams
      )

    UNION ALL

    -- Admins no Sino (quando habilitado)
    SELECT ap.id, ap.full_name, ap.email, 'Admin'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_admins_inapp = TRUE
      AND ap.role = 'admin'

    UNION ALL

    -- Implantador do projeto
    SELECT ap.id, ap.full_name, ap.email, 'Implantador do projeto'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_project_implementer = TRUE
      AND p_project_id IS NOT NULL
      AND (
        (v_project.implementation_responsible_id IS NOT NULL AND ap.id = v_project.implementation_responsible_id)
        OR (NULLIF(btrim(v_project.phase1_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.phase1_responsible) || '%')
        OR (NULLIF(btrim(v_project.implementation_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.implementation_responsible) || '%')
        OR (NULLIF(btrim(v_project.project_leader), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.project_leader) || '%')
      )

    UNION ALL

    -- Responsável da etapa
    SELECT ap.id, ap.full_name, ap.email, 'Responsável da etapa'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_stage_responsible = TRUE
      AND p_project_id IS NOT NULL
      AND (
        (v_rule.stage = 'infra' AND NULLIF(btrim(v_project.infra_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.infra_responsible) || '%')
        OR (v_rule.stage = 'adherence' AND NULLIF(btrim(v_project.adherence_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.adherence_responsible) || '%')
        OR (v_rule.stage = 'conversion' AND NULLIF(btrim(v_project.conversion_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.conversion_responsible) || '%')
        OR (v_rule.stage = 'environment' AND NULLIF(btrim(v_project.environment_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.environment_responsible) || '%')
        OR (v_rule.stage = 'post' AND NULLIF(btrim(v_project.post_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.post_responsible) || '%')
      )
  ),
  dedup_inapp AS (
    SELECT
      m.id,
      m.full_name,
      m.email,
      string_agg(DISTINCT m.reason, ', ' ORDER BY m.reason) AS reason,
      EXISTS (
        SELECT 1 FROM active_vacations av
        WHERE av.user_id = m.id OR av.name_norm = lower(btrim(m.full_name))
      ) AS on_vacation
    FROM matched_inapp m
    GROUP BY m.id, m.full_name, m.email
  ),
  matched_to_emails AS (
    SELECT ap.email
    FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1
      FROM unnest(COALESCE(v_rule.email_to_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )

    UNION ALL

    SELECT ap.email
    FROM active_profiles ap
    WHERE v_rule.include_project_implementer = TRUE
      AND p_project_id IS NOT NULL
      AND (
        (v_project.implementation_responsible_id IS NOT NULL AND ap.id = v_project.implementation_responsible_id)
        OR (NULLIF(btrim(v_project.phase1_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.phase1_responsible) || '%')
        OR (NULLIF(btrim(v_project.implementation_responsible), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_project.implementation_responsible) || '%')
      )

    UNION ALL

    SELECT btrim(e) AS email
    FROM unnest(COALESCE(v_rule.extra_emails, '{}'::text[])) AS e
    WHERE e IS NOT NULL AND btrim(e) <> ''
  ),
  matched_cc_emails AS (
    SELECT ap.email
    FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1
      FROM unnest(COALESCE(v_rule.email_cc_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )
  )
  SELECT
    COALESCE((SELECT array_agg(d.id ORDER BY d.full_name) FROM dedup_inapp d), '{}'::uuid[]),
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', d.id,
            'full_name', d.full_name,
            'email', d.email,
            'reason', d.reason,
            'on_vacation', d.on_vacation
          ) ORDER BY d.full_name
        )
        FROM dedup_inapp d
      ),
      '[]'::jsonb
    ),
    COALESCE((SELECT array_agg(DISTINCT lower(btrim(t.email)) ORDER BY lower(btrim(t.email))) FROM matched_to_emails t), '{}'::text[]),
    COALESCE(
      (
        SELECT array_agg(DISTINCT lower(btrim(c.email)) ORDER BY lower(btrim(c.email)))
        FROM matched_cc_emails c
        WHERE lower(btrim(c.email)) NOT IN (SELECT lower(btrim(t2.email)) FROM matched_to_emails t2)
      ),
      '{}'::text[]
    )
  INTO v_inapp_user_ids, v_inapp_users, v_to_emails, v_cc_emails;

  SELECT COALESCE(array_agg(DISTINCT e ORDER BY e), '{}'::text[])
  INTO v_all_emails
  FROM unnest(COALESCE(v_to_emails, '{}'::text[]) || COALESCE(v_cc_emails, '{}'::text[])) AS e
  WHERE e IS NOT NULL AND btrim(e) <> '';

  RETURN jsonb_build_object(
    'is_active', v_rule.is_active,
    'event_key', v_rule.event_key,
    'system_type', v_effective_system,
    'system_slug', v_system_slug,
    'inapp_user_ids', to_jsonb(COALESCE(v_inapp_user_ids, '{}'::uuid[])),
    'inapp_users', COALESCE(v_inapp_users, '[]'::jsonb),
    'to_emails', to_jsonb(COALESCE(v_to_emails, '{}'::text[])),
    'cc_emails', to_jsonb(COALESCE(v_cc_emails, '{}'::text[])),
    'all_emails', to_jsonb(COALESCE(v_all_emails, '{}'::text[]))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_event_routing_recipients(TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_event_routing_recipients(TEXT, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 4. Higienização de responsible_name_mapping e sync_project_responsibles()
-- ============================================================================
UPDATE public.responsible_name_mapping
SET user_id = NULL
WHERE user_id IN (
  SELECT id FROM public.profiles WHERE is_active = FALSE
);

CREATE OR REPLACE FUNCTION public.sync_project_responsibles()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  found_user_id uuid;
BEGIN
  -- Project Leader
  IF NEW.project_leader IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.project_leader
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.project_leader AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.project_leader_id := found_user_id;
  END IF;

  -- Adherence
  IF NEW.adherence_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.adherence_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.adherence_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.adherence_responsible_id := found_user_id;
  END IF;

  -- Conversion
  IF NEW.conversion_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.conversion_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.conversion_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.conversion_responsible_id := found_user_id;
  END IF;

  -- Conversion Homologation
  IF NEW.conversion_homologation_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.conversion_homologation_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.conversion_homologation_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.conversion_homologation_responsible_id := found_user_id;
  END IF;

  -- Implementation
  IF NEW.implementation_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.implementation_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.implementation_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.implementation_responsible_id := found_user_id;
  END IF;

  -- Environment
  IF NEW.environment_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.environment_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.environment_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.environment_responsible_id := found_user_id;
  END IF;

  -- Infra
  IF NEW.infra_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.infra_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.infra_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.infra_responsible_id := found_user_id;
  END IF;

  -- Post
  IF NEW.post_responsible IS NOT NULL THEN
    found_user_id := NULL;
    SELECT rnm.user_id INTO found_user_id
    FROM public.responsible_name_mapping rnm
    JOIN public.profiles p ON p.id = rnm.user_id AND p.is_active = TRUE
    WHERE rnm.name = NEW.post_responsible
    LIMIT 1;
    IF found_user_id IS NULL THEN
      SELECT id INTO found_user_id FROM public.profiles WHERE full_name = NEW.post_responsible AND is_active = TRUE LIMIT 1;
    END IF;
    NEW.post_responsible_id := found_user_id;
  END IF;

  RETURN NEW;
END;
$function$;

-- ============================================================================
-- 5. Triggers Dinâmicos de Notificação In-App e Disparo n8n (Sem Hardcode)
-- ============================================================================

-- 5.1. notify_post_stage_activation (sem Alana Silva e sem listas fixas)
CREATE OR REPLACE FUNCTION public.notify_post_stage_activation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_client_name TEXT;
  v_ticket_num TEXT;
  v_start_date_str TEXT;
  v_end_date_str TEXT;
  v_routing JSONB;
  v_uid UUID;
BEGIN
  IF NEW.post_status = 'in-progress' AND (OLD.post_status IS DISTINCT FROM 'in-progress') THEN
    v_routing := public.resolve_event_routing_recipients('post_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    v_client_name := COALESCE(NEW.client_name, 'Cliente não identificado');
    v_ticket_num := COALESCE(NEW.ticket_number, '');
    v_start_date_str := to_char(COALESCE(NEW.post_start_date, (NOW() AT TIME ZONE 'America/Sao_Paulo')::date), 'DD/MM/YYYY');
    v_end_date_str := to_char(
      COALESCE(
        NEW.post_end_date,
        NEW.post_support_end_date,
        public.fn_add_business_days(COALESCE(NEW.post_start_date, (NOW() AT TIME ZONE 'America/Sao_Paulo')::date), 9)
      ),
      'DD/MM/YYYY'
    );

    FOR v_uid IN
      SELECT DISTINCT (val)::uuid
      FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_uid
          AND n.project_id = NEW.id
          AND n.stage = 'post'
          AND n.type = 'new_demand'
          AND n.created_at > now() - interval '6 hours'
      ) THEN
        INSERT INTO public.notifications (
          user_id,
          project_id,
          type,
          stage,
          priority,
          title,
          message,
          action_url,
          category
        ) VALUES (
          v_uid,
          NEW.id,
          'new_demand',
          'post',
          'high',
          'Início do Pós-Implantação: ' || v_client_name,
          'A implantação de ' || v_client_name || CASE WHEN v_ticket_num <> '' THEN ' (#' || v_ticket_num || ')' ELSE '' END || ' foi concluída. Período de pós-implantação (2 semanas úteis) de ' || v_start_date_str || ' até ' || v_end_date_str || '. Criar grupo de WhatsApp com o cliente.',
          '/projects?id=' || NEW.id,
          'operational'
        );
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.2. notify_environment_config_events (dono único dos eventos de ambiente)
CREATE OR REPLACE FUNCTION public.notify_environment_config_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_routing JSONB;
  v_uid UUID;
  v_client_name TEXT;
  v_ticket_num TEXT;
  v_resp_env TEXT;
  v_old_start TEXT;
  v_new_start TEXT;
BEGIN
  v_client_name := COALESCE(NEW.client_name, 'Cliente não identificado');
  v_ticket_num := COALESCE(NEW.ticket_number, '');
  v_resp_env := COALESCE(NEW.environment_responsible, '');

  -- EVENTO 1: Demanda iniciada na etapa 4 (in-progress)
  IF NEW.environment_status = 'in-progress'
     AND (OLD.environment_status IS DISTINCT FROM 'in-progress')
     AND (OLD.environment_status IS DISTINCT FROM 'done') THEN
    v_routing := public.resolve_event_routing_recipients('environment_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) THEN
      FOR v_uid IN
        SELECT DISTINCT (val)::uuid
        FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
      LOOP
        INSERT INTO public.notifications (
          user_id, project_id, type, stage, priority, title, message, action_url, category
        ) VALUES (
          v_uid,
          NEW.id,
          'new_demand',
          'environment',
          'normal',
          'Nova Configuração de Ambiente: ' || v_client_name,
          'Há uma nova configuração de ambiente pendente para o cliente ' || v_client_name || CASE WHEN v_ticket_num <> '' THEN ' (#' || v_ticket_num || ')' ELSE '' END || '.',
          '/deployments/environment-config',
          'operational'
        );
      END LOOP;
    END IF;
  END IF;

  -- EVENTO 2: Handover Automático na conclusão do ambiente (done)
  IF NEW.environment_status = 'done' AND (OLD.environment_status IS DISTINCT FROM 'done') THEN
    v_routing := public.resolve_event_routing_recipients('environment_completed', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) THEN
      FOR v_uid IN
        SELECT DISTINCT (val)::uuid
        FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
      LOOP
        INSERT INTO public.notifications (
          user_id, project_id, type, stage, priority, title, message, action_url, category
        ) VALUES (
          v_uid,
          NEW.id,
          'task_completed',
          'environment',
          'high',
          'Ambiente Concluído: ' || v_client_name,
          'A configuração de ambiente de ' || v_client_name || CASE WHEN v_ticket_num <> '' THEN ' (#' || v_ticket_num || ')' ELSE '' END || ' foi finalizada' || CASE WHEN v_resp_env <> '' THEN ' por ' || v_resp_env ELSE '' END || '. Os dados de acesso já estão disponíveis no Hub para a implantação da Fase 1.',
          '/deployments/environment-config',
          'operational'
        );
      END LOOP;
    END IF;
  END IF;

  -- EVENTO 3: Reprogramação de datas da Fase 1 -> Notifica Infra/Ambiente ativos e Admins
  IF (NEW.environment_status = 'in-progress' OR v_resp_env <> '') THEN
    v_old_start := COALESCE(OLD.implementation_phase1->>'startDate', OLD.implementation_phase1->>'start_date', OLD.implementation_start_date::text);
    v_new_start := COALESCE(NEW.implementation_phase1->>'startDate', NEW.implementation_phase1->>'start_date', NEW.implementation_start_date::text);

    IF v_new_start IS NOT NULL AND v_old_start IS NOT NULL AND v_new_start <> v_old_start THEN
      v_routing := public.resolve_event_routing_recipients('environment_started', NEW.id, NEW.system_type);
      IF COALESCE((v_routing->>'is_active')::boolean, TRUE) THEN
        FOR v_uid IN
          SELECT DISTINCT (val)::uuid
          FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
        LOOP
          INSERT INTO public.notifications (
            user_id, project_id, type, stage, priority, title, message, action_url, category
          ) VALUES (
            v_uid,
            NEW.id,
            'schedule_changed',
            'environment',
            'high',
            'Reprogramação de Implantação: ' || v_client_name,
            'A data de início da Fase 1 de ' || v_client_name || ' foi reprogramada de ' || public.format_date_br(v_old_start) || ' para ' || public.format_date_br(v_new_start) || '. Verifique o novo prazo limite de entrega do ambiente.',
            '/deployments/environment-config',
            'operational'
          );
        END LOOP;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.3. notify_project_stage_lifecycle_events (deduplicado: focado em infra sem repetir ambiente)
CREATE OR REPLACE FUNCTION public.notify_project_stage_lifecycle_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_routing JSONB;
  v_uid UUID;
  v_client_name TEXT;
  v_resp_infra TEXT;
BEGIN
  v_client_name := COALESCE(NEW.client_name, 'Cliente não identificado');
  v_resp_infra := COALESCE(NEW.infra_responsible, '');

  -- EVENTO 1: Infraestrutura Concluída (infra_status -> 'done')
  IF NEW.infra_status = 'done' AND (OLD.infra_status IS DISTINCT FROM 'done') THEN
    v_routing := public.resolve_event_routing_recipients('infra_public_submitted', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) THEN
      FOR v_uid IN
        SELECT DISTINCT (val)::uuid
        FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
      LOOP
        INSERT INTO public.notifications (
          user_id, project_id, type, stage, priority, title, message, action_url, category
        ) VALUES (
          v_uid,
          NEW.id,
          'task_completed',
          'infra',
          'normal',
          'Análise de Infra Concluída: ' || v_client_name,
          'A análise de infraestrutura do cliente ' || v_client_name || ' foi finalizada' || CASE WHEN v_resp_infra <> '' THEN ' por ' || v_resp_infra ELSE '' END || '.',
          '/projects?id=' || NEW.id,
          'operational'
        );
      END LOOP;
    END IF;
  END IF;

  -- EVENTO 2: Infraestrutura com Bloqueio (infra_status -> 'blocked')
  IF NEW.infra_status = 'blocked' AND (OLD.infra_status IS DISTINCT FROM 'blocked') THEN
    v_routing := public.resolve_event_routing_recipients('infra_blocked', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) THEN
      FOR v_uid IN
        SELECT DISTINCT (val)::uuid
        FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) AS val
      LOOP
        INSERT INTO public.notifications (
          user_id, project_id, type, stage, priority, title, message, action_url, category
        ) VALUES (
          v_uid,
          NEW.id,
          'issue_reported',
          'infra',
          'urgent',
          'ALERTA: Infraestrutura Bloqueada: ' || v_client_name,
          'A infraestrutura de ' || v_client_name || ' está bloqueada. Motivo: ' || COALESCE(NEW.infra_blocking_reason, 'Pendente de validação técnica.'),
          '/projects?id=' || NEW.id,
          'operational'
        );
      END LOOP;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.4. fn_handle_infra_dispatch (dinâmico via notification_routing_rules)
CREATE OR REPLACE FUNCTION public.fn_handle_infra_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
BEGIN
  IF NEW.infra_status = 'in-progress' AND (OLD.infra_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.infra_dispatched_at IS NOT NULL OR NEW.infra_dispatched_at IS NOT NULL OR OLD.infra_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF OLD.infra_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'analise_infraestrutura'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.infra_dispatched_at := COALESCE(OLD.infra_dispatched_at, NEW.infra_dispatched_at, now());
      NEW.infra_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('infra_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.infra_dispatched_at := now();
    NEW.infra_dispatch_done := TRUE;
    NEW.infra_dispatched_by := COALESCE(NEW.last_update_by, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id,
        COALESCE(NEW.client_name, 'Cliente'),
        COALESCE(NEW.system_type, 'Sistema'),
        COALESCE(NEW.ticket_number, ''),
        'analise_infraestrutura',
        now(),
        COALESCE(NEW.last_update_by, 'Sistema'),
        v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao registrar auditoria de analise_infraestrutura: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook de analise-infraestrutura: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.5. fn_handle_adherence_dispatch (dinâmico via notification_routing_rules)
CREATE OR REPLACE FUNCTION public.fn_handle_adherence_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
BEGIN
  IF NEW.adherence_status = 'in-progress' AND (OLD.adherence_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.adherence_dispatched_at IS NOT NULL OR NEW.adherence_dispatched_at IS NOT NULL OR OLD.adherence_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF OLD.adherence_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'analise_aderencia'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.adherence_dispatched_at := COALESCE(OLD.adherence_dispatched_at, NEW.adherence_dispatched_at, now());
      NEW.adherence_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('adherence_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.adherence_dispatched_at := now();
    NEW.adherence_dispatch_done := TRUE;
    NEW.adherence_dispatched_by := COALESCE(NEW.last_update_by, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id,
        COALESCE(NEW.client_name, 'Cliente'),
        COALESCE(NEW.system_type, 'Sistema'),
        COALESCE(NEW.ticket_number, ''),
        'analise_aderencia',
        now(),
        COALESCE(NEW.last_update_by, 'Sistema'),
        v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao registrar auditoria de analise_aderencia: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook de analise-aderencia: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.6. fn_handle_conversion_dispatch (sem hugo.santariosi, dinâmico via notification_routing_rules)
CREATE OR REPLACE FUNCTION public.fn_handle_conversion_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
BEGIN
  IF NEW.conversion_status = 'in-progress' AND (OLD.conversion_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.conversion_dispatched_at IS NOT NULL OR NEW.conversion_dispatched_at IS NOT NULL OR OLD.conversion_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF OLD.conversion_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'conversao_dados'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.conversion_dispatched_at := COALESCE(OLD.conversion_dispatched_at, NEW.conversion_dispatched_at, now());
      NEW.conversion_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('conversion_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.conversion_dispatched_at := now();
    NEW.conversion_dispatch_done := TRUE;
    NEW.conversion_dispatched_by := COALESCE(NEW.last_update_by, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id,
        COALESCE(NEW.client_name, 'Cliente'),
        COALESCE(NEW.system_type, 'Sistema'),
        COALESCE(NEW.ticket_number, ''),
        'conversao_dados',
        now(),
        COALESCE(NEW.last_update_by, 'Sistema'),
        v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao registrar auditoria de conversao_dados: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/conversao-dados',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/conversao-dados',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook de conversao-dados: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.7. fn_handle_environment_preparation_dispatch (sem hugo.santariosi, dinâmico via notification_routing_rules)
CREATE OR REPLACE FUNCTION public.fn_handle_environment_preparation_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
BEGIN
  IF NEW.environment_status = 'in-progress' AND (OLD.environment_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.environment_dispatched_at IS NOT NULL OR NEW.environment_dispatched_at IS NOT NULL OR OLD.environment_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF OLD.environment_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'environment_preparation_requested'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.environment_dispatched_at := COALESCE(OLD.environment_dispatched_at, NEW.environment_dispatched_at, now());
      NEW.environment_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('environment_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.environment_dispatched_at := now();
    NEW.environment_dispatch_done := TRUE;
    NEW.environment_dispatched_by := COALESCE(NEW.last_update_by, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id,
        COALESCE(NEW.client_name, 'Cliente'),
        COALESCE(NEW.system_type, 'Sistema'),
        COALESCE(NEW.ticket_number, ''),
        'environment_preparation_requested',
        now(),
        COALESCE(NEW.last_update_by, 'Sistema'),
        v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao registrar auditoria de environment_preparation_requested: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/preparacao-ambiente',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/preparacao-ambiente',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook de preparacao-ambiente: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5.8. fn_handle_knowledge_transition_dispatch (sincronizado com notification_routing_rules + buckets DTC)
CREATE OR REPLACE FUNCTION public.fn_handle_knowledge_transition_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_project RECORD;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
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

    SELECT p.id, p.client_name, p.system_type, p.ticket_number
      INTO v_project
    FROM public.projects p
    WHERE p.id = NEW.project_id;

    v_routing := public.resolve_event_routing_recipients('dtc_completed', NEW.project_id, v_project.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_recipients FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    SELECT
      jsonb_build_object(
        'diretoria', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'diretoria'), '[]'::jsonb),
        'produtos', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'produtos'), '[]'::jsonb),
        'pos_implantacao', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'pos_implantacao'), '[]'::jsonb)
      )
    INTO v_recipients_by_bucket
    FROM public.get_operational_recipients_for_system(v_project.system_type) r
    WHERE r.bucket IN ('diretoria', 'produtos', 'pos_implantacao');

    NEW.email_dispatched_at := now();
    NEW.email_dispatch_done := TRUE;
    NEW.email_dispatched_by := COALESCE(NULLIF(TRIM(NEW.email_dispatched_by), ''), 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.project_id,
        COALESCE(v_project.client_name, 'Cliente'),
        COALESCE(v_project.system_type, 'Sistema'),
        COALESCE(v_project.ticket_number, ''),
        'transicao_conhecimento_concluida',
        now(),
        NEW.email_dispatched_by,
        v_recipients,
        jsonb_build_object(
          'source', 'trigger_dtc_completed',
          'to_emails', v_to_emails,
          'cc_emails', v_cc_emails,
          'recipients_by_bucket', v_recipients_by_bucket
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
      'project', row_to_json(v_project),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_recipients),
      'recipients_by_bucket', v_recipients_by_bucket
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/transicao-conhecimento',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/transicao-conhecimento',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha ao despachar webhook de transicao-conhecimento: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- ============================================================================
-- 6. RPC public.get_my_operational_briefing() (Copiloto Personalizado)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_operational_briefing()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile RECORD;
  v_role_slugs TEXT[] := '{}'::text[];
  v_role_labels TEXT[] := '{}'::text[];
  v_system_names TEXT[] := '{}'::text[];
  v_orion_systems TEXT[] := '{}'::text[];
  v_is_global BOOLEAN := TRUE;
  v_active_projects INT := 0;
  v_blocked_projects INT := 0;
  v_upcoming_golives JSONB := '[]'::jsonb;
  v_active_post JSONB := '[]'::jsonb;
  v_stage_focus JSONB := '{}'::jsonb;
  v_upcoming_vacations JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthenticated');
  END IF;

  SELECT p.id, p.full_name, p.role, p.team, COALESCE(p.teams, '{}'::text[]) AS teams
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid
  LIMIT 1;

  SELECT
    COALESCE(array_agg(DISTINCT r.slug), '{}'::text[]),
    COALESCE(array_agg(DISTINCT r.name ORDER BY r.name), '{}'::text[])
  INTO v_role_slugs, v_role_labels
  FROM public.user_operational_roles uor
  JOIN public.operational_roles r ON r.id = uor.role_id AND r.is_active = TRUE
  WHERE uor.user_id = v_uid;

  SELECT
    COALESCE(array_agg(DISTINCT s.name ORDER BY s.name), '{}'::text[]),
    COALESCE(array_agg(DISTINCT s.name ORDER BY s.name) FILTER (WHERE s.category = 'orion'), '{}'::text[])
  INTO v_system_names, v_orion_systems
  FROM public.user_operational_systems uos
  JOIN public.operational_systems s ON s.id = uos.system_id AND s.is_active = TRUE
  WHERE uos.user_id = v_uid;

  -- Escopo focado nos sistemas Orion do colaborador quando possui 1 ou 2 sistemas Orion e não é Diretoria/BKO global
  IF cardinality(v_orion_systems) BETWEEN 1 AND 2
     AND NOT ('diretoria' = ANY(v_role_slugs))
     AND NOT ('gestao_bko' = ANY(v_role_slugs)) THEN
    v_is_global := FALSE;
  END IF;

  WITH scoped_projects AS (
    SELECT p.*
    FROM public.projects p
    WHERE COALESCE(p.is_deleted, FALSE) = FALSE
      AND p.global_status IN ('todo', 'in-progress', 'blocked')
      AND (
        v_is_global = TRUE
        OR p.system_type = ANY(v_orion_systems)
      )
  )
  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE global_status = 'blocked')::int,
    jsonb_build_object(
      'infra_in_progress', COUNT(*) FILTER (WHERE infra_status = 'in-progress')::int,
      'adherence_in_progress', COUNT(*) FILTER (WHERE adherence_status = 'in-progress')::int,
      'conversion_in_progress', COUNT(*) FILTER (WHERE conversion_status = 'in-progress')::int,
      'environment_in_progress', COUNT(*) FILTER (WHERE environment_status = 'in-progress')::int,
      'implementation_in_progress', COUNT(*) FILTER (WHERE implementation_status = 'in-progress')::int,
      'post_in_progress', COUNT(*) FILTER (WHERE post_status = 'in-progress')::int
    )
  INTO v_active_projects, v_blocked_projects, v_stage_focus
  FROM scoped_projects;

  -- Próximos Go-Lives (Fase 1 nos próximos 14 dias)
  WITH scoped_golives AS (
    SELECT
      p.id,
      p.client_name,
      p.system_type,
      COALESCE(NULLIF(p.implementation_phase1->>'startDate', ''), NULLIF(p.implementation_phase1->>'start_date', ''), p.implementation_start_date::text) AS phase1_start,
      COALESCE(NULLIF(p.implementation_phase1->>'endDate', ''), NULLIF(p.implementation_phase1->>'end_date', ''), p.implementation_end_date::text) AS phase1_end,
      COALESCE(NULLIF(p.implementation_phase1->>'responsible', ''), p.implementation_responsible, 'A definir') AS responsible
    FROM public.projects p
    WHERE COALESCE(p.is_deleted, FALSE) = FALSE
      AND p.global_status IN ('todo', 'in-progress', 'blocked')
      AND (v_is_global = TRUE OR p.system_type = ANY(v_orion_systems))
  ),
  dated_golives AS (
    SELECT *
    FROM scoped_golives
    WHERE phase1_start ~ '^\d{4}-\d{2}-\d{2}'
      AND (substring(phase1_start from 1 for 10)::date BETWEEN CURRENT_DATE - 3 AND CURRENT_DATE + 14)
    ORDER BY substring(phase1_start from 1 for 10)::date ASC
    LIMIT 6
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'client_name', client_name,
        'system_type', system_type,
        'phase1_start', substring(phase1_start from 1 for 10),
        'phase1_end', CASE WHEN phase1_end ~ '^\d{4}-\d{2}-\d{2}' THEN substring(phase1_end from 1 for 10) ELSE NULL END,
        'responsible', responsible
      )
    ),
    '[]'::jsonb
  )
  INTO v_upcoming_golives
  FROM dated_golives;

  -- Projetos atualmente em Pós-Implantação
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', sub.id,
        'client_name', sub.client_name,
        'system_type', sub.system_type,
        'post_start', sub.post_start_date,
        'post_end', COALESCE(sub.post_end_date, sub.post_support_end_date),
        'post_responsible', COALESCE(NULLIF(btrim(sub.post_responsible), ''), 'A definir')
      )
    ),
    '[]'::jsonb
  )
  INTO v_active_post
  FROM (
    SELECT p.id, p.client_name, p.system_type, p.post_start_date, p.post_end_date, p.post_support_end_date, p.post_responsible
    FROM public.projects p
    WHERE COALESCE(p.is_deleted, FALSE) = FALSE
      AND p.post_status = 'in-progress'
      AND (v_is_global = TRUE OR p.system_type = ANY(v_orion_systems))
    ORDER BY COALESCE(p.post_end_date, p.post_support_end_date) ASC NULLS LAST
    LIMIT 6
  ) sub;

  -- Férias ativas ou nos próximos 14 dias
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', v.id,
        'collaborator_name', v.implantador_name,
        'role_label', v.role_label,
        'start_date', v.start_date,
        'end_date', v.end_date,
        'is_active_now', (CURRENT_DATE BETWEEN v.start_date AND v.end_date)
      ) ORDER BY v.start_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_upcoming_vacations
  FROM public.implantador_vacations v
  WHERE v.end_date >= CURRENT_DATE
    AND v.start_date <= CURRENT_DATE + 14;

  RETURN jsonb_build_object(
    'user_name', COALESCE(v_profile.full_name, 'Colaborador'),
    'role_slugs', to_jsonb(v_role_slugs),
    'role_labels', to_jsonb(v_role_labels),
    'system_names', to_jsonb(v_system_names),
    'orion_systems', to_jsonb(v_orion_systems),
    'is_global_scope', v_is_global,
    'active_projects_count', v_active_projects,
    'blocked_projects_count', v_blocked_projects,
    'stage_focus', v_stage_focus,
    'upcoming_golives', v_upcoming_golives,
    'active_post_projects', v_active_post,
    'upcoming_vacations', v_upcoming_vacations,
    'generated_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_operational_briefing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_operational_briefing() TO authenticated, service_role;

-- ============================================================================
-- 7. Notificação de Novidades / Changelog
-- ============================================================================
INSERT INTO public.notifications (
  type,
  category,
  stage,
  priority,
  permission_resource,
  title,
  message,
  action_url
)
SELECT
  'release_feature',
  'changelog',
  'general',
  'normal',
  'projects',
  'Sincronização Operacional, Radar de Risco & Motor de Disparos',
  'O Mapeamento Operacional agora conecta todo o HUB: Motor Visual de Regras de Disparo em /admin/notifications, Radar de Cobertura & Bus Factor com Férias Universais em /admin/mapeamento, menções @analista com aviso no sino, seletores inteligentes por etapa e Briefing Semanal Personalizado no Copiloto.',
  '/admin/mapeamento'
WHERE NOT EXISTS (
  SELECT 1 FROM public.notifications
  WHERE category = 'changelog'
    AND title = 'Sincronização Operacional, Radar de Risco & Motor de Disparos'
);
