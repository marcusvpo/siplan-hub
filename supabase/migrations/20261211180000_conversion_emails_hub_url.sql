-- Links do Siplan HUB nos e-mails da Conversão e Homologação.
-- O endereço correto do HUB é https://siplanhub.vercel.app (não hub.siplan.com.br).
-- Reescreve só a constante de URL das funções que montam o payload desses e-mails,
-- preservando o restante da definição em vigor.
DO $mig$
DECLARE
  v_fn regprocedure;
  v_def text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.emit_conversion_event(uuid,text)'::regprocedure,
    'public.fn_handle_conversion_dispatch()'::regprocedure
  ] LOOP
    v_def := pg_get_functiondef(v_fn);
    IF position('https://hub.siplan.com.br' IN v_def) > 0 THEN
      EXECUTE replace(v_def, 'https://hub.siplan.com.br', 'https://siplanhub.vercel.app');
    END IF;
  END LOOP;
END
$mig$;
