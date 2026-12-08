-- Migration: Tabela dedicada para o Documento de Transição de Conhecimento (DTC)
-- Data: 2026-11-27
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- 1. Tabela principal de Documentos de Transição de Conhecimento
CREATE TABLE IF NOT EXISTS public.project_knowledge_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL UNIQUE REFERENCES public.projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed')),
  document_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  pdf_storage_path TEXT,
  html_storage_path TEXT,
  email_dispatched_at TIMESTAMPTZ,
  email_dispatch_done BOOLEAN NOT NULL DEFAULT FALSE,
  email_dispatched_by TEXT,
  submitted_at TIMESTAMPTZ,
  submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_knowledge_transitions_project_id
  ON public.project_knowledge_transitions (project_id);

CREATE INDEX IF NOT EXISTS idx_project_knowledge_transitions_status
  ON public.project_knowledge_transitions (status);

-- 2. Segurança e RLS estrita (somente usuários autenticados autorizados)
ALTER TABLE public.project_knowledge_transitions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.project_knowledge_transitions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_knowledge_transitions TO authenticated, service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_knowledge_transitions'
      AND policyname = 'Authorized users can view knowledge transitions'
  ) THEN
    CREATE POLICY "Authorized users can view knowledge transitions"
      ON public.project_knowledge_transitions FOR SELECT TO authenticated
      USING (public.has_permission(auth.uid(), 'implantadores_transicao', 'view'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_knowledge_transitions'
      AND policyname = 'Authorized users can insert knowledge transitions'
  ) THEN
    CREATE POLICY "Authorized users can insert knowledge transitions"
      ON public.project_knowledge_transitions FOR INSERT TO authenticated
      WITH CHECK (public.has_permission(auth.uid(), 'implantadores_transicao', 'edit'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_knowledge_transitions'
      AND policyname = 'Authorized users can update knowledge transitions'
  ) THEN
    CREATE POLICY "Authorized users can update knowledge transitions"
      ON public.project_knowledge_transitions FOR UPDATE TO authenticated
      USING (public.has_permission(auth.uid(), 'implantadores_transicao', 'edit'))
      WITH CHECK (public.has_permission(auth.uid(), 'implantadores_transicao', 'edit'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_knowledge_transitions'
      AND policyname = 'Authorized users can delete knowledge transitions'
  ) THEN
    CREATE POLICY "Authorized users can delete knowledge transitions"
      ON public.project_knowledge_transitions FOR DELETE TO authenticated
      USING (public.has_permission(auth.uid(), 'implantadores_transicao', 'edit'));
  END IF;
END $$;

-- 3. Trigger de atualização e trava atômica de disparo único ao n8n
CREATE OR REPLACE FUNCTION public.fn_handle_knowledge_transition_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_project RECORD;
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
        ARRAY['ana.queiroz@siplan.com.br', 'luiz.lucente@siplan.com.br'],
        jsonb_build_object(
          'transition_id', NEW.id,
          'pdf_storage_path', NEW.pdf_storage_path,
          'html_storage_path', NEW.html_storage_path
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
      'old_record', row_to_json(OLD)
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

DROP TRIGGER IF EXISTS trg_project_knowledge_transitions_dispatch ON public.project_knowledge_transitions;
CREATE TRIGGER trg_project_knowledge_transitions_dispatch
  BEFORE UPDATE ON public.project_knowledge_transitions
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_knowledge_transition_dispatch();

-- 4. Notificação de novidade (Changelog)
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
  'release_feature',
  'implantadores_transicao',
  'Novo Editor de Transição de Conhecimento (DTC)',
  'A aba Transição do projeto agora gera e abre o Documento de Transição em tela dedicada, com pré-preenchimento das etapas do HUB, cálculo automático de 10 dias úteis do pós-implantação, rich text em Situação e Considerações Finais, movimentações dinâmicas por sistema e exportação em PDF e HTML interativo.',
  '/implantadores/transicao'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_feature'
    AND permission_resource = 'implantadores_transicao'
    AND title = 'Novo Editor de Transição de Conhecimento (DTC)'
    AND action_url = '/implantadores/transicao'
);
