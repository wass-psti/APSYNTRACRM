BEGIN;
-- A discussion belongs to the signed workspace and immutable native/legacy PO identity.
-- No order lifecycle, financial data, or historical source payload is modified.
CREATE TABLE public.order_intake_discussion_comments (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 order_id uuid NOT NULL,
 record_kind text NOT NULL CHECK (record_kind IN ('native','legacy')),
 author_id uuid NOT NULL DEFAULT auth.uid(),
 author_name text NOT NULL DEFAULT 'Workspace member',
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000 AND body ~ '[^[:space:]]'),
 created_at timestamptz NOT NULL DEFAULT transaction_timestamp()
);
CREATE INDEX oi_discussion_order_history_idx ON public.order_intake_discussion_comments
 (workspace_id,record_kind,order_id,created_at DESC,id DESC);
ALTER TABLE public.order_intake_discussion_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_intake_discussion_comments FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.order_intake_discussion_comments TO authenticated;
GRANT INSERT(id,workspace_id,order_id,record_kind,body) ON public.order_intake_discussion_comments TO authenticated;
CREATE POLICY oi_discussion_read ON public.order_intake_discussion_comments FOR SELECT TO authenticated USING (
 workspace_id=(SELECT public.current_workspace_id((SELECT auth.uid())))
 AND (SELECT public.has_module_access('order-intake',(SELECT auth.uid())))
 AND EXISTS(SELECT 1 FROM public.order_intake_operational_registry r WHERE r.workspace_id=order_intake_discussion_comments.workspace_id
   AND r.id=order_intake_discussion_comments.order_id AND r.record_kind=order_intake_discussion_comments.record_kind));
CREATE POLICY oi_discussion_post ON public.order_intake_discussion_comments FOR INSERT TO authenticated WITH CHECK (
 author_id=(SELECT auth.uid()) AND workspace_id=(SELECT public.current_workspace_id((SELECT auth.uid())))
 AND (SELECT public.has_module_access('order-intake',(SELECT auth.uid())))
 AND EXISTS(SELECT 1 FROM public.order_intake_operational_registry r WHERE r.workspace_id=order_intake_discussion_comments.workspace_id
   AND r.id=order_intake_discussion_comments.order_id AND r.record_kind=order_intake_discussion_comments.record_kind));
-- Derive the display name from the signed actor, never from the client.
CREATE FUNCTION public.oi_discussion_set_author() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 NEW.author_id:=auth.uid();
 SELECT coalesce(nullif(btrim(p.display_name),''),'Workspace member') INTO NEW.author_name
 FROM public.profiles p WHERE p.id=NEW.author_id;
 NEW.author_name:=coalesce(NEW.author_name,'Workspace member');
 NEW.created_at:=transaction_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.oi_discussion_set_author() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER oi_discussion_set_author BEFORE INSERT ON public.order_intake_discussion_comments
 FOR EACH ROW EXECUTE FUNCTION public.oi_discussion_set_author();

CREATE FUNCTION public.order_intake_discussion_read(p_order_id uuid,p_kind text,p_before timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE w uuid:=public.current_workspace_id(auth.uid()); result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_module_access('order-intake',auth.uid()),false)
 OR NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry r WHERE r.workspace_id=w AND r.id=p_order_id AND r.record_kind=p_kind)
 THEN RAISE EXCEPTION 'ORDER_INTAKE_DISCUSSION_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF (p_before IS NULL) IS DISTINCT FROM (p_before_id IS NULL) THEN
  RAISE EXCEPTION 'Invalid discussion cursor' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(q)-'ordinal' ORDER BY q.ordinal) FILTER(WHERE q.ordinal<=50),'[]'::jsonb),'hasMore',count(*)>50)
 INTO result FROM (
  SELECT limited.*,row_number() OVER(ORDER BY limited.created_at DESC,limited.id DESC) ordinal FROM (
   SELECT * FROM public.order_intake_discussion_comments WHERE workspace_id=w AND order_id=p_order_id AND record_kind=p_kind
    AND (p_before IS NULL OR (created_at,id)<(p_before,p_before_id))
   ORDER BY created_at DESC,id DESC LIMIT 51
  ) limited
 ) q;
 RETURN result;
END $$;
CREATE FUNCTION public.order_intake_discussion_post(p_id uuid,p_order_id uuid,p_kind text,p_body text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=auth.uid(); w uuid:=public.current_workspace_id(u); r public.order_intake_discussion_comments%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT coalesce(public.has_module_access('order-intake',u),false)
 OR NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry v WHERE v.workspace_id=w AND v.id=p_order_id AND v.record_kind=p_kind)
 THEN RAISE EXCEPTION 'ORDER_INTAKE_DISCUSSION_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_body IS NULL OR char_length(p_body)>5000 OR p_body !~ '[^[:space:]]' THEN
  RAISE EXCEPTION 'Enter a comment of 1–5000 characters' USING ERRCODE='22023'; END IF;
 INSERT INTO public.order_intake_discussion_comments(id,workspace_id,order_id,record_kind,body)
 VALUES(p_id,w,p_order_id,p_kind,p_body) ON CONFLICT DO NOTHING;
 SELECT * INTO r FROM public.order_intake_discussion_comments WHERE id=p_id;
 IF r.id IS NULL OR r.workspace_id<>w OR r.order_id<>p_order_id OR r.record_kind<>p_kind
 OR r.author_id<>u OR r.body<>p_body THEN RAISE EXCEPTION 'Comment request conflict' USING ERRCODE='PT409'; END IF;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.order_intake_discussion_read(uuid,text,timestamptz,uuid),public.order_intake_discussion_post(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.order_intake_discussion_read(uuid,text,timestamptz,uuid),public.order_intake_discussion_post(uuid,uuid,text,text) TO authenticated;
COMMIT;
