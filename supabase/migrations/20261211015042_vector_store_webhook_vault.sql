-- =============================================================================
-- Vector Store OpenAI — webhook n8n com segredo lido do Vault
-- -----------------------------------------------------------------------------
-- Substitui o trigger legado n8n_openai_vector_webhook_trigger em
-- public.assistant_knowledge_versions, que chamava
-- supabase_functions.http_request com o header x-webhook-secret embutido em
-- texto na definição do trigger.
--
-- Agora o disparo passa por public.fn_dispatch_openai_vector_store_webhook():
--   * lê o segredo do Vault pelo nome 'n8n_hub_webhook_secret' (mesmo nome
--     usado pelos webhooks de conversão; credencial n8n "Siplan HUB - Webhook
--     Secret", header x-webhook-secret);
--   * sem segredo no Vault: RAISE WARNING e não dispara (INSERT segue normal);
--   * payload compatível com o formato do supabase_functions.http_request
--     (type/table/schema/record/old_record); o workflow n8n mNQ9HfJUls39FIVi
--     usa webhookBody.record;
--   * mesma URL, evento (AFTER INSERT), cláusula WHEN e timeout (30000 ms)
--     do trigger legado em produção.
--
-- Pré-requisito: o segredo 'n8n_hub_webhook_secret' precisa existir no Vault
-- antes de aplicar; caso contrário a sincronização automática do Vector Store
-- deixa de ser disparada (apenas WARNING no log).
-- Migration idempotente: pode ser reaplicada sem efeito colateral.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_dispatch_openai_vector_store_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_secret  text;
  v_payload jsonb;
BEGIN
  BEGIN
    SELECT ds.decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets ds
    WHERE ds.name = 'n8n_hub_webhook_secret'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_secret := NULL;
  END;

  IF NULLIF(btrim(v_secret), '') IS NULL THEN
    RAISE WARNING 'Segredo n8n_hub_webhook_secret ausente no Vault; webhook update-openai-vector-store não disparado para versão %', NEW.id;
    RETURN NEW;
  END IF;

  v_payload := jsonb_build_object(
    'type', TG_OP,
    'table', TG_TABLE_NAME,
    'schema', TG_TABLE_SCHEMA,
    'record', to_jsonb(NEW),
    'old_record', NULL
  );

  BEGIN
    PERFORM net.http_post(
      url := 'http://n8n.siplan.com.br:5678/webhook/update-openai-vector-store',
      body := v_payload,
      params := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-secret', v_secret
      ),
      timeout_milliseconds := 30000
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Falha webhook update-openai-vector-store: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_dispatch_openai_vector_store_webhook() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.fn_dispatch_openai_vector_store_webhook() IS
  'Dispara o webhook n8n update-openai-vector-store ao inserir uma versão em assistant_knowledge_versions. Segredo lido do Vault (n8n_hub_webhook_secret).';

DROP TRIGGER IF EXISTS n8n_openai_vector_webhook_trigger ON public.assistant_knowledge_versions;

CREATE TRIGGER n8n_openai_vector_webhook_trigger
AFTER INSERT ON public.assistant_knowledge_versions
FOR EACH ROW
WHEN (NEW.webhook_sync_status = 'syncing' AND (NEW.metadata ->> 'manual_sync') IS NULL)
EXECUTE FUNCTION public.fn_dispatch_openai_vector_store_webhook();
