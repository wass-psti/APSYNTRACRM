-- Exercise the actual private canonical rich validator only in the existing
-- disposable Board acceptance database. Production data is never touched.
DO $$
DECLARE
  cell jsonb := '{"type":"tableCell","content":[{"type":"paragraph","content":[{"type":"text","text":"Ready","marks":[{"type":"textSize","attrs":{"size":24}}]}]}]}';
  rtl jsonb := '{"type":"tableCell","content":[{"type":"paragraph","attrs":{"direction":"rtl"},"content":[{"type":"text","text":"مرحبا"}]}]}';
  head_a jsonb := '{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Task"}]}]}';
  head_b jsonb := '{"type":"tableHeader","content":[{"type":"paragraph","content":[{"type":"text","text":"Owner"}]}]}';
  row_a jsonb; row_b jsonb; tab jsonb; rich jsonb; bad jsonb; invalid jsonb[];
BEGIN
  row_a := jsonb_build_object('type','tableRow','content',jsonb_build_array(head_a,head_b));
  row_b := jsonb_build_object('type','tableRow','content',jsonb_build_array(cell,rtl));
  tab := jsonb_build_object('type','table','content',jsonb_build_array(row_a,row_b));
  rich := jsonb_build_object('version',1,'document',jsonb_build_object('type','doc','content',jsonb_build_array(tab,'{"type":"paragraph","content":[{"type":"text","text":"Thank you 🎉"}]}'::jsonb)));
  IF private.wm_board_update_rich_body_v1(rich) IS DISTINCT FROM E'Task\tOwner\nReady\tمرحبا\nThank you 🎉' THEN
    RAISE EXCEPTION 'Composer parity fallback mismatch';
  END IF;
  invalid := ARRAY[
    jsonb_set(rich,'{document,content,0,content,1,content,0,content,0,content,0,marks,0,attrs,size}','999'),
    jsonb_set(rich,'{document,content,0,content,1,content,1,content,0,attrs,direction}','"evil"'),
    jsonb_set(rich,'{document,content,0,content,1,content}',jsonb_build_array(cell)),
    jsonb_set(rich,'{document,content,0,content,1,content,0,attrs}','{"colspan":2}',true),
    jsonb_set(rich,'{document,content,0,content,1,content,1,content}',jsonb_build_array(tab)),
    jsonb_set(rich,'{document,content,0,content}',(SELECT jsonb_agg(row_a) FROM generate_series(1,11))),
    jsonb_set(rich,'{document,content,0,content,0,content}',(SELECT jsonb_agg(head_a) FROM generate_series(1,11)))
  ];
  FOREACH bad IN ARRAY invalid LOOP
    BEGIN
      PERFORM private.wm_board_update_rich_body_v1(bad);
      RAISE EXCEPTION 'Unsafe rich content unexpectedly accepted';
    EXCEPTION WHEN SQLSTATE '22023' THEN
      NULL;
    END;
  END LOOP;
  IF private.wm_board_update_rich_body_v1('{"version":1,"document":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Existing update"}]}]}}') <> 'Existing update' THEN
    RAISE EXCEPTION 'Legacy canonical rich content changed';
  END IF;
END $$;
SELECT 'BOARD_COMPOSER_PARITY_SQL_PASS' AS result;
