-- Migration: Migração lossless dos 4 DTCs legados (projects.custom_fields->'dtc')
-- para public.project_knowledge_transitions no formato unificado, sem disparar e-mails.
-- Data: 2026-12-03
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

DO $$
DECLARE
  v_proj RECORD;
  v_dtc JSONB;
  v_installed_systems JSONB;
  v_installed_version TEXT;
  v_conversion_summary TEXT;
  v_access_cards JSONB;
  v_os_rows JSONB;
  v_pg_rows JSONB;
  v_situation_topics JSONB;
  v_daily_logs JSONB;
  v_movements_metrics JSONB;
  v_local_team JSONB;
  v_operational_gains JSONB;
  v_pending_items JSONB;
  v_suggestions JSONB;
  v_pending_tickets JSONB;
  v_delivery_date TEXT;
  v_phase1_start TEXT;
  v_post_start TEXT;
  v_post_end TEXT;
  v_support_team TEXT;
  v_doc JSONB;
  v_conv_lexical TEXT;
  v_empty_lexical CONSTANT TEXT := '{"root":{"children":[{"children":[],"direction":null,"format":"","indent":0,"type":"paragraph","version":1,"textFormat":0,"textStyle":""}],"direction":null,"format":"","indent":0,"type":"root","version":1}}';
  v_host_raw TEXT;
  v_host_ip TEXT;
  v_host_port TEXT;
  v_submitted_at TIMESTAMPTZ;
BEGIN
  FOR v_proj IN
    SELECT
      p.id,
      p.client_name,
      p.system_type,
      p.legacy_system,
      p.client_phone,
      p.client_email,
      p.client_primary_contact,
      p.implementation_responsible,
      p.implementation_start_date,
      p.implementation_end_date,
      p.implementation_phase1,
      p.post_start_date,
      p.post_end_date,
      p.post_responsible,
      p.environment_version,
      p.custom_fields->'dtc' AS legacy_dtc
    FROM public.projects p
    WHERE p.id IN (
      '861b3802-1919-4f13-9912-be3517b68446', -- GUARULHOS - 3º TABELIÃO DE NOTAS (#725384)
      'a6d2cd35-f975-4914-977e-2e205756fe85', -- FRANCA - REGISTRO DE IMOVEIS E ANEXOS 01 (#705247)
      'f1b50c51-a0da-41eb-adf8-a9c0d8928838', -- SÃO JOSÉ DO RIO PRETO - TABELIONATO DE NOTAS 04 (#711915)
      'f1e1f001-1887-4841-9c17-95ac880d283c'  -- CATANDUVA - REGISTRO DE IMOVEIS E ANEXOS 01 (#724462)
    )
      AND p.custom_fields ? 'dtc'
      AND p.custom_fields->'dtc' IS NOT NULL
      AND p.custom_fields->'dtc' <> 'null'::jsonb
      AND NOT EXISTS (
        SELECT 1 FROM public.project_knowledge_transitions t
        WHERE t.project_id = p.id
      )
  LOOP
    v_dtc := v_proj.legacy_dtc;

    -- 1. Sistemas instalados & versão
    SELECT COALESCE(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'name', s_name,
            'version', NULLIF(btrim(COALESCE(v_dtc->'systemVersionsList'->>s_name, '')), '')
          )
        )
      ),
      '[]'::jsonb
    )
    INTO v_installed_systems
    FROM (
      SELECT btrim(elem) AS s_name
      FROM unnest(string_to_array(COALESCE(NULLIF(btrim(v_dtc->>'systemsInstalled'), ''), v_proj.system_type, ''), ',')) elem
      WHERE btrim(elem) <> ''
    ) sub;

    v_installed_version := COALESCE(
      NULLIF(btrim(v_proj.environment_version), ''),
      NULLIF(btrim(v_dtc->'systemVersionsList'->>(v_proj.system_type)), ''),
      NULLIF(btrim(v_dtc->>'systemVersions'), ''),
      ''
    );

    -- 2. Datas
    v_delivery_date := COALESCE(
      substring(COALESCE(v_proj.implementation_phase1->>'endDate', '') FROM '^\d{4}-\d{2}-\d{2}'),
      to_char(v_proj.implementation_end_date AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
      ''
    );
    v_phase1_start := COALESCE(
      substring(COALESCE(v_proj.implementation_phase1->>'startDate', '') FROM '^\d{4}-\d{2}-\d{2}'),
      to_char(v_proj.implementation_start_date AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
      ''
    );
    v_post_start := COALESCE(to_char(v_proj.post_start_date, 'YYYY-MM-DD'), '');
    v_post_end := COALESCE(to_char(v_proj.post_end_date, 'YYYY-MM-DD'), '');

    v_support_team := COALESCE(
      NULLIF(btrim(v_dtc->>'analystResponsible'), ''),
      NULLIF(btrim(v_proj.post_responsible), ''),
      ''
    );

    -- 3. Conversão
    v_conversion_summary := concat_ws(
      ' · ',
      NULLIF(btrim(v_proj.legacy_system), ''),
      CASE
        WHEN COALESCE((v_dtc->>'hadConversion')::boolean, FALSE) AND NULLIF(btrim(v_dtc->>'convertedData'), '') IS NOT NULL
          THEN 'Dados: ' || btrim(v_dtc->>'convertedData')
        ELSE NULL
      END
    );

    IF COALESCE((v_dtc->>'hadConversion')::boolean, FALSE) AND NULLIF(btrim(v_dtc->>'convertedData'), '') IS NOT NULL THEN
      v_conv_lexical := jsonb_build_object(
        'root', jsonb_build_object(
          'type', 'root',
          'version', 1,
          'direction', 'ltr',
          'format', '',
          'indent', 0,
          'children', jsonb_build_array(
            jsonb_build_object(
              'type', 'paragraph',
              'version', 1,
              'direction', 'ltr',
              'format', '',
              'indent', 0,
              'textFormat', 0,
              'textStyle', '',
              'children', jsonb_build_array(
                jsonb_build_object(
                  'type', 'text',
                  'version', 1,
                  'detail', 0,
                  'format', 0,
                  'mode', 'normal',
                  'style', '',
                  'text', 'Dados convertidos: ' || btrim(v_dtc->>'convertedData')
                )
              )
            )
          )
        )
      )::text;
    ELSE
      v_conv_lexical := v_empty_lexical;
    END IF;

    -- 4. Cards de Acesso legados (SO + PostgreSQL)
    v_access_cards := '[]'::jsonb;
    v_os_rows := '[]'::jsonb;
    IF NULLIF(btrim(COALESCE(v_dtc->>'osType', '') || ' ' || COALESCE(v_dtc->>'osVersion', '')), '') IS NOT NULL THEN
      v_os_rows := v_os_rows || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-os-type',
        'label', 'Sistema',
        'value', btrim(concat_ws(' ', NULLIF(btrim(v_dtc->>'osType'), ''), NULLIF(btrim(v_dtc->>'osVersion'), ''))),
        'kind', 'text'
      ));
    END IF;
    IF NULLIF(btrim(v_dtc->>'soLogin'), '') IS NOT NULL THEN
      v_os_rows := v_os_rows || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-os-login',
        'label', 'Usuário',
        'value', btrim(v_dtc->>'soLogin'),
        'kind', 'text'
      ));
    END IF;
    IF jsonb_array_length(v_os_rows) > 0 THEN
      v_access_cards := v_access_cards || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-os',
        'title', CASE WHEN NULLIF(btrim(v_dtc->>'osType'), '') IS NOT NULL THEN 'Servidor ' || btrim(v_dtc->>'osType') ELSE 'Servidor Principal' END,
        'rows', v_os_rows,
        'source', 'manual'
      ));
    END IF;

    v_pg_rows := '[]'::jsonb;
    v_host_raw := COALESCE(btrim(v_dtc->>'postgresHost'), '');
    IF v_host_raw ~ '^.+:[0-9]{2,5}$' THEN
      v_host_ip := regexp_replace(v_host_raw, ':[0-9]{2,5}$', '');
      v_host_port := regexp_replace(v_host_raw, '^.+:', '');
      v_pg_rows := v_pg_rows || jsonb_build_array(
        jsonb_build_object('id', 'legacy-pg-host', 'label', 'Host / IP', 'value', v_host_ip, 'kind', 'ip'),
        jsonb_build_object('id', 'legacy-pg-port', 'label', 'Porta', 'value', v_host_port, 'kind', 'port')
      );
    ELSIF v_host_raw <> '' THEN
      v_pg_rows := v_pg_rows || jsonb_build_array(
        jsonb_build_object('id', 'legacy-pg-host', 'label', 'Host / IP', 'value', v_host_raw, 'kind', 'ip')
      );
    END IF;
    IF NULLIF(btrim(v_dtc->>'postgresVersion'), '') IS NOT NULL THEN
      v_pg_rows := v_pg_rows || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-pg-ver', 'label', 'Versão', 'value', btrim(v_dtc->>'postgresVersion'), 'kind', 'text'
      ));
    END IF;
    IF NULLIF(btrim(v_dtc->>'postgresUser'), '') IS NOT NULL THEN
      v_pg_rows := v_pg_rows || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-pg-user', 'label', 'Usuário', 'value', btrim(v_dtc->>'postgresUser'), 'kind', 'text'
      ));
    END IF;
    IF jsonb_array_length(v_pg_rows) > 0 THEN
      v_access_cards := v_access_cards || jsonb_build_array(jsonb_build_object(
        'id', 'legacy-postgres',
        'title', 'PostgreSQL',
        'rows', v_pg_rows,
        'source', 'manual'
      ));
    END IF;

    -- 5. Situação da Implantação (preservando Lexical de implantationProcess no tópico 3)
    v_situation_topics := jsonb_build_array(
      jsonb_build_object('id', 'sit-contexto', 'title', '1. Contexto Geral e Atividades', 'content', v_empty_lexical),
      jsonb_build_object('id', 'sit-conversao', 'title', '2. Conversão de Dados', 'content', v_conv_lexical),
      jsonb_build_object(
        'id', 'sit-implantacao',
        'title', '3. Implantação do Sistema',
        'content', COALESCE(NULLIF(v_dtc->>'implantationProcess', ''), v_empty_lexical)
      ),
      jsonb_build_object(
        'id', 'sit-observacoes',
        'title', '4. Observações',
        'content', COALESCE(NULLIF(v_dtc->>'postImplantationProcess', ''), v_empty_lexical)
      ),
      jsonb_build_object('id', 'sit-escreventes', 'title', '5. Escreventes', 'content', v_empty_lexical)
    );

    -- 6. Relatos diários
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', 'legacy-log-' || ord::text,
          'date', COALESCE(btrim(elem->>'date'), ''),
          'description', btrim(elem->>'description')
        )
        ORDER BY ord
      ),
      '[]'::jsonb
    )
    INTO v_daily_logs
    FROM jsonb_array_elements(COALESCE(v_dtc->'implantationProcessLogs', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    WHERE NULLIF(btrim(elem->>'description'), '') IS NOT NULL;

    -- 7. Preset de Movimentações Pós-Virada por sistema
    IF v_proj.system_type ILIKE '%Orion REG%' THEN
      v_movements_metrics := '[
        {"id":"reg-td-recep","label":"Títulos Recepcionados de TD","value":0,"variant":"primary"},
        {"id":"reg-pj-recep","label":"Títulos Recepcionados de PJ","value":0,"variant":"dark"},
        {"id":"reg-td-reg","label":"Títulos Registrados de TD","value":0,"variant":"muted"},
        {"id":"reg-pj-reg","label":"Títulos Registrados de PJ","value":0,"variant":"primary"},
        {"id":"reg-pj-dev","label":"Títulos Devolvidos de PJ","value":0,"variant":"muted"},
        {"id":"reg-cert","label":"Pedidos de Certidão - Recepcionados e Lançados TD e PJ","value":0,"variant":"primary"}
      ]'::jsonb;
    ELSIF v_proj.system_type ILIKE '%Orion TN%' THEN
      v_movements_metrics := '[
        {"id":"tn-escrituras","label":"Escrituras Lavradas","value":0,"variant":"primary"},
        {"id":"tn-procuracoes","label":"Procurações","value":0,"variant":"dark"},
        {"id":"tn-firmas","label":"Reconhecimentos de Firma","value":0,"variant":"muted"},
        {"id":"tn-autenticacoes","label":"Autenticações","value":0,"variant":"primary"},
        {"id":"tn-certidoes","label":"Certidões Emitidas","value":0,"variant":"dark"}
      ]'::jsonb;
    ELSIF v_proj.system_type ILIKE '%Orion PRO%' THEN
      v_movements_metrics := '[
        {"id":"pro-protocolados","label":"Títulos Protocolados","value":0,"variant":"primary"},
        {"id":"pro-intimacoes","label":"Intimações Expedidas","value":0,"variant":"dark"},
        {"id":"pro-pagamentos","label":"Pagamentos / Quitações","value":0,"variant":"muted"},
        {"id":"pro-protestos","label":"Protestos Lavrados","value":0,"variant":"primary"},
        {"id":"pro-cancel-cert","label":"Cancelamentos e Certidões","value":0,"variant":"dark"}
      ]'::jsonb;
    ELSE
      v_movements_metrics := '[
        {"id":"gen-recep","label":"Atos Recepcionados","value":0,"variant":"primary"},
        {"id":"gen-concl","label":"Atos Concluídos","value":0,"variant":"dark"},
        {"id":"gen-cert","label":"Certidões Emitidas","value":0,"variant":"muted"}
      ]'::jsonb;
    END IF;

    -- 8. Equipe Local unificada (merge deduplicado employeesList + keyUsersList)
    WITH raw_emps AS (
      SELECT
        ord::int AS seq,
        btrim(elem->>'name') AS name,
        regexp_replace(lower(btrim(elem->>'name')), '^(dr\.?|dra\.?|sr\.?|sra\.?)\s+', '') AS norm_key,
        NULLIF(btrim(elem->>'role'), '') AS role,
        NULLIF(btrim(elem->>'department'), '') AS department
      FROM jsonb_array_elements(COALESCE(v_dtc->'employeesList', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
      WHERE NULLIF(btrim(elem->>'name'), '') IS NOT NULL
    ),
    raw_kus AS (
      SELECT
        (1000 + ord::int) AS seq,
        btrim(elem->>'name') AS name,
        regexp_replace(lower(btrim(elem->>'name')), '^(dr\.?|dra\.?|sr\.?|sra\.?)\s+', '') AS norm_key,
        NULLIF(btrim(elem->>'phone'), '') AS phone
      FROM jsonb_array_elements(COALESCE(v_dtc->'keyUsersList', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
      WHERE NULLIF(btrim(elem->>'name'), '') IS NOT NULL
    ),
    merged AS (
      SELECT
        COALESCE(e.norm_key, k.norm_key) AS norm_key,
        MIN(COALESCE(e.seq, k.seq)) AS first_seq,
        COALESCE(MAX(e.name), MAX(k.name)) AS name,
        COALESCE(MAX(e.role), 'Key User') AS role,
        MAX(e.department) AS department,
        MAX(k.phone) AS phone,
        BOOL_OR(k.norm_key IS NOT NULL) AS is_key_user
      FROM raw_emps e
      FULL OUTER JOIN raw_kus k ON e.norm_key = k.norm_key
      GROUP BY COALESCE(e.norm_key, k.norm_key)
    ),
    numbered AS (
      SELECT
        row_number() OVER (ORDER BY first_seq) AS rn,
        name, role, department, phone, is_key_user
      FROM merged
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'id', 'legacy-team-' || rn::text,
            'name', name,
            'role', role,
            'department', department,
            'phone', phone,
            'isKeyUser', is_key_user,
            'description', ''
          )
        )
        ORDER BY rn
      ),
      '[]'::jsonb
    )
    INTO v_local_team
    FROM numbered;

    -- 9. Ganhos Operacionais
    SELECT COALESCE(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'id', 'legacy-gain-' || ord::text,
            'title', COALESCE(btrim(elem->>'title'), ''),
            'product', NULLIF(btrim(elem->>'product'), ''),
            'department', NULLIF(btrim(elem->>'department'), ''),
            'description', COALESCE(elem->>'description', '')
          )
        )
        ORDER BY ord
      ),
      '[]'::jsonb
    )
    INTO v_operational_gains
    FROM jsonb_array_elements(COALESCE(v_dtc->'implantationGainsList', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    WHERE NULLIF(btrim(COALESCE(elem->>'title', '')), '') IS NOT NULL
       OR NULLIF(btrim(COALESCE(elem->>'description', '')), '') IS NOT NULL;

    -- 10. Pendências da Implantação
    SELECT COALESCE(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'id', 'legacy-pend-' || ord::text,
            'title', COALESCE(btrim(elem->>'title'), ''),
            'status', COALESCE(NULLIF(btrim(elem->>'status'), ''), 'Pendente'),
            'product', NULLIF(btrim(elem->>'product'), ''),
            'department', NULLIF(btrim(elem->>'department'), ''),
            'assignedTo', NULLIF(btrim(elem->>'assignedTo'), ''),
            'description', COALESCE(elem->>'description', '')
          )
        )
        ORDER BY ord
      ),
      '[]'::jsonb
    )
    INTO v_pending_items
    FROM jsonb_array_elements(COALESCE(v_dtc->'implantationPendingList', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    WHERE NULLIF(btrim(COALESCE(elem->>'title', '')), '') IS NOT NULL
       OR NULLIF(btrim(COALESCE(elem->>'description', '')), '') IS NOT NULL;

    -- 11. Sugestões de Melhoria
    SELECT COALESCE(
      jsonb_agg(
        jsonb_strip_nulls(
          jsonb_build_object(
            'id', 'legacy-sugg-' || ord::text,
            'title', COALESCE(btrim(elem->>'title'), ''),
            'status', COALESCE(NULLIF(btrim(elem->>'status'), ''), 'Pendente'),
            'product', NULLIF(btrim(elem->>'product'), ''),
            'department', NULLIF(btrim(elem->>'department'), ''),
            'assignedTo', NULLIF(btrim(elem->>'assignedTo'), ''),
            'description', COALESCE(elem->>'description', '')
          )
        )
        ORDER BY ord
      ),
      '[]'::jsonb
    )
    INTO v_suggestions
    FROM jsonb_array_elements(COALESCE(v_dtc->'implantationSuggestionsList', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    WHERE NULLIF(btrim(COALESCE(elem->>'title', '')), '') IS NOT NULL
       OR NULLIF(btrim(COALESCE(elem->>'description', '')), '') IS NOT NULL;

    -- 12. Chamados Pendentes (0800)
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', 'legacy-ticket-' || ord::text,
          'number', COALESCE(btrim(elem->>'number'), ''),
          'description', COALESCE(btrim(elem->>'description'), ''),
          'status', CASE WHEN elem->>'status' IN ('open', 'in_progress', 'closed') THEN elem->>'status' ELSE 'open' END
        )
        ORDER BY ord
      ),
      '[]'::jsonb
    )
    INTO v_pending_tickets
    FROM jsonb_array_elements(COALESCE(v_dtc->'tickets', '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    WHERE NULLIF(btrim(COALESCE(elem->>'number', '')), '') IS NOT NULL
       OR NULLIF(btrim(COALESCE(elem->>'description', '')), '') IS NOT NULL;

    -- 13. Montar documento final
    v_doc := jsonb_strip_nulls(
      jsonb_build_object(
        'submodule', '',
        'installedVersion', v_installed_version,
        'installedSystems', v_installed_systems,
        'deliveryDate', v_delivery_date,
        'supportTeam', v_support_team,
        'conversionSummary', v_conversion_summary,
        'postStartDate', v_post_start,
        'postEndDate', v_post_end,
        'clientOficial', COALESCE(NULLIF(btrim(v_dtc->>'oficial'), ''), NULLIF(btrim(v_proj.client_primary_contact), ''), ''),
        'clientResponsible', NULLIF(btrim(v_dtc->>'clientResponsible'), ''),
        'clientResponsiblePhone', NULLIF(btrim(v_dtc->>'clientResponsiblePhone'), ''),
        'clientPhone', COALESCE(NULLIF(btrim(v_dtc->>'clientPhone'), ''), NULLIF(btrim(v_proj.client_phone), ''), ''),
        'clientEmail', COALESCE(NULLIF(btrim(v_dtc->>'clientEmail'), ''), NULLIF(btrim(v_proj.client_email), ''), ''),
        'accessCards', v_access_cards,
        'situationTopics', v_situation_topics,
        'dailyLogs', v_daily_logs,
        'movementsPeriodStart', v_phase1_start,
        'movementsPeriodEnd', v_delivery_date,
        'movementsMetrics', v_movements_metrics,
        'movementsNotes', '',
        'localTeam', v_local_team,
        'positivePoints', '[]'::jsonb,
        'operationalGains', v_operational_gains,
        'pendingItems', v_pending_items,
        'improvementSuggestions', v_suggestions,
        'pendingTickets', v_pending_tickets,
        'clientSatisfactionScore', CASE
          WHEN (v_dtc->>'clientSatisfactionScore') ~ '^[1-5]$' THEN (v_dtc->>'clientSatisfactionScore')::int
          ELSE NULL
        END,
        'finalConsiderations', COALESCE(v_dtc->>'finalConsiderations', ''),
        'customSections', '[]'::jsonb,
        'overriddenFields', jsonb_build_array('installedVersion', 'conversionSummary'),
        'lastSyncedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    );

    BEGIN
      v_submitted_at := NULLIF(btrim(v_dtc->>'submittedAt'), '')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      v_submitted_at := NULL;
    END;

    INSERT INTO public.project_knowledge_transitions (
      project_id,
      status,
      document_data,
      signed_attachments,
      email_dispatch_done,
      submitted_at
    )
    VALUES (
      v_proj.id,
      'draft',
      v_doc,
      '[]'::jsonb,
      FALSE,
      v_submitted_at
    )
    ON CONFLICT (project_id) DO NOTHING;
  END LOOP;
END $$;

-- Changelog da fusão e Biblioteca de DTCs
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
  'release_improvement',
  'implantadores_transicao',
  'Biblioteca de DTCs e Fusão Completa do Documento de Transição',
  'A tela /implantadores/transicao agora funciona como Biblioteca oficial de Documentos de Transição (DTC) com filtros, KPIs e acesso rápido. Os DTCs existentes (como 3º TN de Guarulhos, Franca, Catanduva e SJRP) foram migrados sem perda de dados, incorporando Ganhos Operacionais, Pendências, Sugestões de Melhoria, Chamados 0800, Relatos Diários, Satisfação, Geração com IA, Voz, Ações WhatsApp e Histórico do Projeto no novo layout.',
  '/implantadores/transicao'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_improvement'
    AND permission_resource = 'implantadores_transicao'
    AND title = 'Biblioteca de DTCs e Fusão Completa do Documento de Transição'
);
