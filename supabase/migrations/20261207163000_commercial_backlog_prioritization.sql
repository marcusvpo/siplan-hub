-- ============================================================================
-- Migration: Priorização Comercial Zero-Storage Financeiro (Aba Orion)
-- ============================================================================
-- Cria:
--   1. public.commercial_priority_rules   (parâmetros da régua, nunca valores de clientes)
--   2. public.commercial_backlog_entries  (espelho qualitativo da aba Orion — ZERO colunas em R$)
--   3. public.commercial_backlog_sync_runs (auditoria das sincronizações)
--   4. RBAC (commercial_prioritization: view, edit, execute, manage) + RLS estrita
--   5. RPCs get_commercial_backlog_sync_context() e apply_commercial_backlog_sync()
--   6. Notificação de changelog para a nova tela /commercial/priorizacao
-- ============================================================================

-- 1. Tabela de parâmetros dinâmicos da régua (restrita a commercial_prioritization:manage)
CREATE TABLE IF NOT EXISTS public.commercial_priority_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  weight_mrr NUMERIC(4,2) NOT NULL DEFAULT 0.60 CHECK (weight_mrr >= 0 AND weight_mrr <= 1),
  weight_impl NUMERIC(4,2) NOT NULL DEFAULT 0.40 CHECK (weight_impl >= 0 AND weight_impl <= 1),
  maxima_mrr_threshold NUMERIC(12,2) NOT NULL DEFAULT 3500.00 CHECK (maxima_mrr_threshold >= 0),
  alta_mrr_threshold NUMERIC(12,2) NOT NULL DEFAULT 1500.00 CHECK (alta_mrr_threshold >= 0),
  mrr_reference_ceiling NUMERIC(12,2) NOT NULL DEFAULT 9000.00 CHECK (mrr_reference_ceiling > 0),
  impl_per_week_ceiling NUMERIC(12,2) NOT NULL DEFAULT 15000.00 CHECK (impl_per_week_ceiling > 0),
  system_baseline_weeks JSONB NOT NULL DEFAULT '{"Orion TN": 2, "Orion PRO": 1, "Orion REG": 1.5}'::jsonb,
  alert_stalled_days_priority INTEGER NOT NULL DEFAULT 15 CHECK (alert_stalled_days_priority BETWEEN 1 AND 365),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.commercial_priority_rules IS
  'Parâmetros genéricos da régua de priorização comercial (Zero-Storage Financeiro: não armazena valores de clientes).';

-- Seed idempotente da regra padrão ativa
INSERT INTO public.commercial_priority_rules (
  is_active,
  weight_mrr,
  weight_impl,
  maxima_mrr_threshold,
  alta_mrr_threshold,
  mrr_reference_ceiling,
  impl_per_week_ceiling,
  system_baseline_weeks,
  alert_stalled_days_priority
)
SELECT
  true,
  0.60,
  0.40,
  3500.00,
  1500.00,
  9000.00,
  15000.00,
  '{"Orion TN": 2, "Orion PRO": 1, "Orion REG": 1.5}'::jsonb,
  15
WHERE NOT EXISTS (
  SELECT 1 FROM public.commercial_priority_rules WHERE is_active = true
);

-- 2. Tabela espelho qualitativo da aba Orion (100% Zero-Storage Financeiro)
CREATE TABLE IF NOT EXISTS public.commercial_backlog_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cod_pn TEXT NOT NULL,
  client_name_sheet TEXT NOT NULL,
  system_type TEXT NOT NULL CHECK (system_type IN ('Orion TN', 'Orion PRO', 'Orion REG')),
  sales_order_number_sheet INTEGER NOT NULL DEFAULT 0,
  contract_number TEXT,
  sale_date DATE,
  training_date_sheet DATE,
  sheet_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (sheet_status IN ('pending', 'partial_delivered', 'awaiting_billing', 'do_not_prioritize', 'removed_from_sheet')),
  partial_delivery_note TEXT,
  matched_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  match_method TEXT CHECK (match_method IN ('sales_order', 'cod_pn', 'fuzzy_name', 'unmatched')),
  divergences JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority_level TEXT NOT NULL DEFAULT 'padrao'
    CHECK (priority_level IN ('acordo_comercial', 'maxima', 'alta', 'padrao', 'aguardar')),
  internal_rank_order INTEGER NOT NULL DEFAULT 400,
  priority_reasons TEXT[] NOT NULL DEFAULT '{}'::text[],
  commercial_agreement BOOLEAN NOT NULL DEFAULT false,
  commercial_agreement_reason TEXT,
  commercial_agreement_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  commercial_agreement_at TIMESTAMPTZ,
  criticality_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_commercial_backlog_entry UNIQUE (cod_pn, system_type, sales_order_number_sheet)
);

COMMENT ON TABLE public.commercial_backlog_entries IS
  'Espelho qualitativo da aba Orion da planilha comercial correlacionado com public.projects (Zero-Storage Financeiro: sem cifras em R$).';

CREATE INDEX IF NOT EXISTS idx_cbe_matched_project
  ON public.commercial_backlog_entries (matched_project_id);

CREATE INDEX IF NOT EXISTS idx_cbe_priority_order
  ON public.commercial_backlog_entries (internal_rank_order ASC, sale_date ASC);

CREATE INDEX IF NOT EXISTS idx_cbe_sheet_status
  ON public.commercial_backlog_entries (sheet_status);

-- 3. Tabela de auditoria das execuções de sincronização
CREATE TABLE IF NOT EXISTS public.commercial_backlog_sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN ('power_automate', 'windows_sync', 'hub_upload', 'n8n_webhook', 'recalc')),
  file_sha256 TEXT,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  rows_read INTEGER NOT NULL DEFAULT 0,
  entries_upserted INTEGER NOT NULL DEFAULT 0,
  matched_count INTEGER NOT NULL DEFAULT 0,
  unmatched_count INTEGER NOT NULL DEFAULT 0,
  divergences_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.commercial_backlog_sync_runs IS
  'Histórico operacional das sincronizações do backlog comercial (sem dados financeiros).';

CREATE INDEX IF NOT EXISTS idx_cbsr_created_at
  ON public.commercial_backlog_sync_runs (created_at DESC);

-- Triggers updated_at
DROP TRIGGER IF EXISTS trg_commercial_priority_rules_updated_at ON public.commercial_priority_rules;
CREATE TRIGGER trg_commercial_priority_rules_updated_at
  BEFORE UPDATE ON public.commercial_priority_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_commercial_backlog_entries_updated_at ON public.commercial_backlog_entries;
CREATE TRIGGER trg_commercial_backlog_entries_updated_at
  BEFORE UPDATE ON public.commercial_backlog_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. RBAC: cadastrar permissões commercial_prioritization
INSERT INTO public.app_permissions (resource, action, description) VALUES
  ('commercial_prioritization', 'view', 'Visualizar fila de priorização comercial, faróis e auditoria do backlog'),
  ('commercial_prioritization', 'edit', 'Registrar e editar Acordo Comercial de prioridade na fila'),
  ('commercial_prioritization', 'execute', 'Enviar planilha (.xlsx) e disparar sincronização do backlog comercial'),
  ('commercial_prioritization', 'manage', 'Configurar parâmetros e limiares da régua de priorização comercial')
ON CONFLICT (resource, action) DO UPDATE
SET description = EXCLUDED.description;

-- Conceder todas as ações ao perfil admin
INSERT INTO public.app_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.app_roles r
JOIN public.app_permissions p
  ON p.resource = 'commercial_prioritization'
WHERE r.name = 'admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Preservar acesso de leitura para perfis que já possuem acesso ao Comercial
INSERT INTO public.app_role_permissions (role_id, permission_id)
SELECT DISTINCT current_access.role_id, new_permission.id
FROM public.app_role_permissions current_access
JOIN public.app_permissions current_permission
  ON current_permission.id = current_access.permission_id
 AND current_permission.resource IN ('commercial_customers', 'commercial_blockers')
 AND current_permission.action = 'view'
JOIN public.app_permissions new_permission
  ON new_permission.resource = 'commercial_prioritization'
 AND new_permission.action = 'view'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 5. RLS estrita (TO authenticated + has_permission)
ALTER TABLE public.commercial_priority_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_backlog_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_backlog_sync_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "commercial_priority_rules_select_manage" ON public.commercial_priority_rules;
CREATE POLICY "commercial_priority_rules_select_manage"
  ON public.commercial_priority_rules
  FOR SELECT
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'manage'));

DROP POLICY IF EXISTS "commercial_priority_rules_update_manage" ON public.commercial_priority_rules;
CREATE POLICY "commercial_priority_rules_update_manage"
  ON public.commercial_priority_rules
  FOR UPDATE
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'manage'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'manage'));

DROP POLICY IF EXISTS "commercial_backlog_entries_select_view" ON public.commercial_backlog_entries;
CREATE POLICY "commercial_backlog_entries_select_view"
  ON public.commercial_backlog_entries
  FOR SELECT
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'view'));

DROP POLICY IF EXISTS "commercial_backlog_entries_update_edit" ON public.commercial_backlog_entries;
CREATE POLICY "commercial_backlog_entries_update_edit"
  ON public.commercial_backlog_entries
  FOR UPDATE
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'edit'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'edit'));

DROP POLICY IF EXISTS "commercial_backlog_sync_runs_select_view" ON public.commercial_backlog_sync_runs;
CREATE POLICY "commercial_backlog_sync_runs_select_view"
  ON public.commercial_backlog_sync_runs
  FOR SELECT
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'commercial_prioritization', 'view'));

GRANT SELECT, UPDATE ON public.commercial_priority_rules TO authenticated;
GRANT SELECT, UPDATE ON public.commercial_backlog_entries TO authenticated;
GRANT SELECT ON public.commercial_backlog_sync_runs TO authenticated;

-- 6. RPC de leitura de contexto para sincronização (n8n e Edge Function via service_role)
CREATE OR REPLACE FUNCTION public.get_commercial_backlog_sync_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rules jsonb;
  v_projects jsonb;
  v_cod_pn_by_ticket jsonb;
  v_vacations jsonb;
  v_agenda_entries jsonb;
  v_existing_agreements jsonb;
BEGIN
  SELECT to_jsonb(r)
  INTO v_rules
  FROM (
    SELECT
      id,
      weight_mrr,
      weight_impl,
      maxima_mrr_threshold,
      alta_mrr_threshold,
      mrr_reference_ceiling,
      impl_per_week_ceiling,
      system_baseline_weeks,
      alert_stalled_days_priority
    FROM public.commercial_priority_rules
    WHERE is_active = true
    ORDER BY updated_at DESC
    LIMIT 1
  ) r;

  SELECT COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb)
  INTO v_projects
  FROM (
    SELECT
      id,
      client_name,
      ticket_number,
      system_type,
      sales_order_number,
      op_number,
      legacy_system,
      sold_hours,
      global_status,
      infra_status,
      adherence_status,
      conversion_status,
      environment_status,
      modelos_editor_status,
      implementation_status,
      post_status,
      implementation_phase1,
      implementation_phase2,
      updated_at
    FROM public.projects
    WHERE COALESCE(is_deleted, false) = false
      AND COALESCE(is_archived, false) = false
      AND system_type IN ('Orion TN', 'Orion PRO', 'Orion REG')
  ) p;

  SELECT COALESCE(jsonb_object_agg(c.numero_chamado, c.codigo_cliente), '{}'::jsonb)
  INTO v_cod_pn_by_ticket
  FROM (
    SELECT DISTINCT ON (cpv.numero_chamado)
      cpv.numero_chamado::text AS numero_chamado,
      btrim(cpv.codigo_cliente)::text AS codigo_cliente
    FROM public.chamados_processo_venda cpv
    JOIN public.projects pr
      ON pr.ticket_number = cpv.numero_chamado::text
     AND COALESCE(pr.is_deleted, false) = false
     AND COALESCE(pr.is_archived, false) = false
    WHERE cpv.codigo_cliente IS NOT NULL
      AND btrim(cpv.codigo_cliente) <> ''
    ORDER BY cpv.numero_chamado, cpv.data_abertura DESC NULLS LAST
  ) c;

  SELECT COALESCE(jsonb_agg(to_jsonb(v)), '[]'::jsonb)
  INTO v_vacations
  FROM (
    SELECT implantador_name, start_date, end_date, description
    FROM public.implantador_vacations
    WHERE end_date >= (CURRENT_DATE - INTERVAL '15 days')::date
    ORDER BY start_date ASC
  ) v;

  SELECT COALESCE(jsonb_agg(to_jsonb(a)), '[]'::jsonb)
  INTO v_agenda_entries
  FROM (
    SELECT user_name, ticket_number, client_name, subject, activity_type, date
    FROM public.analyst_agenda_entries
    WHERE date >= (CURRENT_DATE - INTERVAL '7 days')::date
      AND date <= (CURRENT_DATE + INTERVAL '180 days')::date
    ORDER BY date ASC
    LIMIT 500
  ) a;

  SELECT COALESCE(jsonb_agg(to_jsonb(ea)), '[]'::jsonb)
  INTO v_existing_agreements
  FROM (
    SELECT
      cod_pn,
      system_type,
      sales_order_number_sheet,
      commercial_agreement,
      commercial_agreement_reason,
      commercial_agreement_by,
      commercial_agreement_at
    FROM public.commercial_backlog_entries
    WHERE commercial_agreement = true
  ) ea;

  RETURN jsonb_build_object(
    'rules', COALESCE(v_rules, '{}'::jsonb),
    'projects', v_projects,
    'cod_pn_by_ticket', v_cod_pn_by_ticket,
    'vacations', v_vacations,
    'agenda_entries', v_agenda_entries,
    'existing_agreements', v_existing_agreements
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_commercial_backlog_sync_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_commercial_backlog_sync_context() TO service_role;

-- 7. RPC transacional idempotente para persistir o backlog sanitizado (ZERO R$)
CREATE OR REPLACE FUNCTION public.apply_commercial_backlog_sync(
  p_entries jsonb,
  p_run jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_run_id uuid;
  v_upserted integer := 0;
  v_matched integer := 0;
  v_unmatched integer := 0;
  v_divergences integer := 0;
  v_removed integer := 0;
  v_seen_keys text[] := '{}'::text[];
  v_key text;
  v_cod_pn text;
  v_system_type text;
  v_order_num integer;
  v_matched_id uuid;
  v_div_json jsonb;
  v_source text;
  v_triggered_by uuid;
BEGIN
  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'p_entries deve ser um array JSON valido';
  END IF;

  -- Protecao defensiva no banco contra vazamento acidental de cifras R$
  IF p_entries::text ~ 'R\$\s*[0-9]' THEN
    RAISE EXCEPTION 'Violacao da politica Zero-Storage Financeiro: cifra monetaria bloqueada no banco';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_entries)
  LOOP
    v_cod_pn := COALESCE(NULLIF(btrim(v_item ->> 'cod_pn'), ''), 'SEM_PN');
    v_system_type := btrim(v_item ->> 'system_type');
    v_order_num := COALESCE(NULLIF(v_item ->> 'sales_order_number_sheet', '')::integer, 0);
    v_matched_id := NULLIF(btrim(COALESCE(v_item ->> 'matched_project_id', '')), '')::uuid;
    v_div_json := COALESCE(v_item -> 'divergences', '[]'::jsonb);

    v_key := v_cod_pn || '|' || v_system_type || '|' || v_order_num::text;
    v_seen_keys := array_append(v_seen_keys, v_key);

    INSERT INTO public.commercial_backlog_entries (
      cod_pn,
      client_name_sheet,
      system_type,
      sales_order_number_sheet,
      contract_number,
      sale_date,
      training_date_sheet,
      sheet_status,
      partial_delivery_note,
      matched_project_id,
      match_method,
      divergences,
      priority_level,
      internal_rank_order,
      priority_reasons,
      commercial_agreement,
      commercial_agreement_reason,
      criticality_flags,
      last_synced_at
    ) VALUES (
      v_cod_pn,
      COALESCE(NULLIF(btrim(v_item ->> 'client_name_sheet'), ''), 'Cliente sem nome'),
      v_system_type,
      v_order_num,
      NULLIF(btrim(COALESCE(v_item ->> 'contract_number', '')), ''),
      NULLIF(btrim(COALESCE(v_item ->> 'sale_date', '')), '')::date,
      NULLIF(btrim(COALESCE(v_item ->> 'training_date_sheet', '')), '')::date,
      COALESCE(NULLIF(btrim(v_item ->> 'sheet_status'), ''), 'pending'),
      NULLIF(btrim(COALESCE(v_item ->> 'partial_delivery_note', '')), ''),
      v_matched_id,
      COALESCE(NULLIF(btrim(v_item ->> 'match_method'), ''), 'unmatched'),
      v_div_json,
      COALESCE(NULLIF(btrim(v_item ->> 'priority_level'), ''), 'padrao'),
      COALESCE(NULLIF(v_item ->> 'internal_rank_order', '')::integer, 400),
      COALESCE(
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item -> 'priority_reasons', '[]'::jsonb))),
        '{}'::text[]
      ),
      COALESCE((v_item ->> 'commercial_agreement')::boolean, false),
      NULLIF(btrim(COALESCE(v_item ->> 'commercial_agreement_reason', '')), ''),
      COALESCE(v_item -> 'criticality_flags', '[]'::jsonb),
      now()
    )
    ON CONFLICT (cod_pn, system_type, sales_order_number_sheet)
    DO UPDATE SET
      client_name_sheet = EXCLUDED.client_name_sheet,
      contract_number = EXCLUDED.contract_number,
      sale_date = EXCLUDED.sale_date,
      training_date_sheet = EXCLUDED.training_date_sheet,
      sheet_status = EXCLUDED.sheet_status,
      partial_delivery_note = EXCLUDED.partial_delivery_note,
      matched_project_id = EXCLUDED.matched_project_id,
      match_method = EXCLUDED.match_method,
      divergences = EXCLUDED.divergences,
      -- Preserva Acordo Comercial manual ja marcado no HUB
      commercial_agreement = CASE
        WHEN public.commercial_backlog_entries.commercial_agreement = true THEN true
        ELSE EXCLUDED.commercial_agreement
      END,
      commercial_agreement_reason = COALESCE(
        NULLIF(public.commercial_backlog_entries.commercial_agreement_reason, ''),
        EXCLUDED.commercial_agreement_reason
      ),
      priority_level = CASE
        WHEN public.commercial_backlog_entries.commercial_agreement = true THEN 'acordo_comercial'
        ELSE EXCLUDED.priority_level
      END,
      internal_rank_order = CASE
        WHEN public.commercial_backlog_entries.commercial_agreement = true THEN 100
        ELSE EXCLUDED.internal_rank_order
      END,
      priority_reasons = EXCLUDED.priority_reasons,
      criticality_flags = EXCLUDED.criticality_flags,
      last_synced_at = now();

    v_upserted := v_upserted + 1;
    IF v_matched_id IS NOT NULL THEN
      v_matched := v_matched + 1;
    ELSE
      v_unmatched := v_unmatched + 1;
    END IF;
    IF jsonb_typeof(v_div_json) = 'array' AND jsonb_array_length(v_div_json) > 0 THEN
      v_divergences := v_divergences + jsonb_array_length(v_div_json);
    END IF;
  END LOOP;

  -- Marca como removidos da planilha os registros que nao vieram na sincronizacao atual (ex.: faturados)
  IF array_length(v_seen_keys, 1) IS NOT NULL THEN
    UPDATE public.commercial_backlog_entries
    SET sheet_status = 'removed_from_sheet',
        last_synced_at = now()
    WHERE sheet_status <> 'removed_from_sheet'
      AND (cod_pn || '|' || system_type || '|' || sales_order_number_sheet::text) <> ALL(v_seen_keys);
    GET DIAGNOSTICS v_removed = ROW_COUNT;
  END IF;

  v_source := COALESCE(NULLIF(btrim(p_run ->> 'source'), ''), 'hub_upload');
  v_triggered_by := NULLIF(btrim(COALESCE(p_run ->> 'triggered_by', '')), '')::uuid;

  INSERT INTO public.commercial_backlog_sync_runs (
    source,
    file_sha256,
    triggered_by,
    rows_read,
    entries_upserted,
    matched_count,
    unmatched_count,
    divergences_count,
    status,
    error_message
  ) VALUES (
    v_source,
    NULLIF(btrim(COALESCE(p_run ->> 'file_sha256', '')), ''),
    v_triggered_by,
    COALESCE(NULLIF(p_run ->> 'rows_read', '')::integer, v_upserted),
    v_upserted,
    v_matched,
    v_unmatched,
    v_divergences,
    COALESCE(NULLIF(btrim(p_run ->> 'status'), ''), 'success'),
    NULLIF(btrim(COALESCE(p_run ->> 'error_message', '')), '')
  )
  RETURNING id INTO v_run_id;

  RETURN jsonb_build_object(
    'ok', true,
    'run_id', v_run_id,
    'stats', jsonb_build_object(
      'rows_read', COALESCE(NULLIF(p_run ->> 'rows_read', '')::integer, v_upserted),
      'entries_upserted', v_upserted,
      'matched_count', v_matched,
      'unmatched_count', v_unmatched,
      'divergences_count', v_divergences,
      'removed_count', v_removed
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_commercial_backlog_sync(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_commercial_backlog_sync(jsonb, jsonb) TO service_role;

-- 8. Notificação de Novidades / Changelog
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
  'commercial_prioritization',
  'Nova tela: Priorização Comercial (Faróis Zero-Storage)',
  'Chegou a central de Priorização Comercial em /commercial/priorizacao. Sincronize a aba Orion da planilha comercial (.xlsx) com política Zero-Storage Financeiro (nenhum valor em reais é salvo ou exibido), acompanhe os 5 Faróis humanos de priorização, gerencie Acordos Comerciais, audite divergências com o HUB e consulte o histórico de sincronizações.',
  '/commercial/priorizacao'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications
  WHERE category = 'changelog'
    AND permission_resource = 'commercial_prioritization'
    AND action_url = '/commercial/priorizacao'
);
