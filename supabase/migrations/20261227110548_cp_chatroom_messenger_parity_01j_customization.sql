-- M10: scoped conversation appearance, aliases, emoji and personal quick reactions.
-- No existing operational rows backfilled; separate sparse state.
BEGIN;
CREATE TABLE private.chatroom_customizations (
  conversation_id uuid PRIMARY KEY REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  theme text NOT NULL CHECK(theme IN ('default','ocean','violet','rose','teal','twilight')),
  quick_emoji text NOT NULL CHECK(quick_emoji IN ('love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think')),
  nicknames jsonb NOT NULL CHECK(jsonb_typeof(nicknames)='object'),
  version bigint NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991)
);
CREATE TABLE private.chatroom_reaction_shortcuts (
  conversation_id uuid NOT NULL REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  shortcuts text[] NOT NULL CHECK(cardinality(shortcuts)=6 AND shortcuts <@ ARRAY['love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think']::text[]),
  version bigint NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY(conversation_id,user_id)
);
ALTER TABLE private.chatroom_customizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.chatroom_reaction_shortcuts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_customizations,private.chatroom_reaction_shortcuts FROM PUBLIC,anon,authenticated;

-- Existing signed reaction write retains its lock, conflict handling and visibility.
ALTER TABLE private.chatroom_message_reactions DROP CONSTRAINT chatroom_message_reactions_reaction_check;
ALTER TABLE private.chatroom_message_reactions ADD CONSTRAINT chatroom_message_reactions_reaction_check
  CHECK(reaction IN ('love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think'));
CREATE OR REPLACE FUNCTION public.chatroom_set_reaction_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_reaction text,p_expected_reaction text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  msg private.chatroom_messages; old_reaction text; recipient uuid;
  changed boolean:=false;
BEGIN
  IF p_reaction IS NOT NULL AND p_reaction NOT IN ('love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think') THEN
    RAISE EXCEPTION 'Invalid reaction' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO msg FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id AND p.user_id=actor AND p.active
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.deleted_at IS NULL
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  SELECT reaction INTO old_reaction FROM private.chatroom_message_reactions
    WHERE message_id=msg.id AND user_id=actor;
  IF old_reaction IS DISTINCT FROM p_reaction THEN
    IF old_reaction IS DISTINCT FROM p_expected_reaction THEN
      RAISE EXCEPTION 'Reaction changed; refresh before retrying' USING ERRCODE='PT409';
    END IF;
    IF p_reaction IS NULL THEN
      DELETE FROM private.chatroom_message_reactions WHERE message_id=msg.id AND user_id=actor;
    ELSE
      INSERT INTO private.chatroom_message_reactions(message_id,user_id,reaction)
        VALUES(msg.id,actor,p_reaction)
        ON CONFLICT(message_id,user_id) DO UPDATE SET reaction=excluded.reaction;
    END IF;
    UPDATE private.chatroom_messages SET reaction_version=reaction_version+1
      WHERE id=msg.id RETURNING * INTO msg;
    changed:=true;
    -- Only authorized visible participants receive the hint. No message
    -- contents, names or reaction data travels through the realtime hint.
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p
      WHERE p.conversation_id=p_conversation_id AND p.active
        AND msg.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)
        AND private.chatroom_active_account(p_workspace_id,p.user_id)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
        'kind','reaction','sequence',msg.sequence),'chatroom-change',
        'chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'messageId',msg.id,'sequence',msg.sequence,'changed',changed,
    'reactionState',private.chatroom_reaction_projection(msg));
END $$;


CREATE FUNCTION private.chatroom_customization_json(p_workspace uuid,p_conversation uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE shared private.chatroom_customizations;
  personal private.chatroom_reaction_shortcuts;
  aliases jsonb;
BEGIN
  SELECT * INTO shared FROM private.chatroom_customizations WHERE conversation_id=p_conversation;
  SELECT * INTO personal FROM private.chatroom_reaction_shortcuts WHERE conversation_id=p_conversation AND user_id=p_actor;
  SELECT coalesce(jsonb_object_agg(p.user_id::text,shared.nicknames->p.user_id::text),'{}'::jsonb)
    INTO aliases FROM private.chatroom_participants p
    WHERE p.conversation_id=p_conversation AND p.active AND shared.nicknames ? p.user_id::text
      AND private.chatroom_active_account(p_workspace,p.user_id);
  RETURN jsonb_build_object('workspaceId',p_workspace,'conversationId',p_conversation,
    'theme',coalesce(shared.theme,'default'),'quickEmoji',coalesce(shared.quick_emoji,'like'),
    'nicknames',aliases,'version',coalesce(shared.version,0),
    'shortcuts',coalesce(personal.shortcuts,ARRAY['love','laugh','wow','sad','angry','like']::text[]),
    'shortcutVersion',coalesce(personal.version,0));
END $$;
REVOKE ALL ON FUNCTION private.chatroom_customization_json(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.chatroom_get_customization_v1(p_workspace_id uuid,p_conversation_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
BEGIN
  PERFORM private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  RETURN private.chatroom_customization_json(p_workspace_id,p_conversation_id,actor);
END $$;

CREATE FUNCTION public.chatroom_set_customization_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_action text,p_value jsonb,p_expected_version bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  shared private.chatroom_customizations;
  personal private.chatroom_reaction_shortcuts;
  theme_key text; emoji_key text; aliases jsonb; alias_id uuid; alias_value text;
  tray text[]; version_now bigint; changed boolean:=false; recipient uuid; last_seq bigint;
BEGIN
  PERFORM private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  IF p_expected_version IS NULL OR p_expected_version<0 OR p_action IS NULL OR p_value IS NULL
    OR p_action NOT IN ('theme','emoji','nickname','shortcuts') THEN
    RAISE EXCEPTION 'Invalid conversation customization' USING ERRCODE='22023';
  END IF;
  IF p_action='shortcuts' THEN
    IF jsonb_typeof(p_value)<>'array' OR jsonb_array_length(p_value)<>6 THEN
      RAISE EXCEPTION 'Choose six reaction shortcuts' USING ERRCODE='22023'; END IF;
    SELECT array_agg(value ORDER BY ordinality) INTO tray FROM jsonb_array_elements_text(p_value) WITH ORDINALITY;
    IF array_position(tray,NULL) IS NOT NULL OR NOT tray <@ ARRAY['love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think']::text[]
      OR (SELECT count(DISTINCT x) FROM unnest(tray) AS x)<>6 THEN
      RAISE EXCEPTION 'Invalid reaction shortcuts' USING ERRCODE='22023'; END IF;
    SELECT * INTO personal FROM private.chatroom_reaction_shortcuts WHERE conversation_id=p_conversation_id AND user_id=actor;
    version_now:=coalesce(personal.version,0);
    changed:=tray IS DISTINCT FROM coalesce(personal.shortcuts,ARRAY['love','laugh','wow','sad','angry','like']::text[]);
    IF changed THEN
      IF version_now<>p_expected_version THEN RAISE EXCEPTION 'Customization changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
      INSERT INTO private.chatroom_reaction_shortcuts VALUES(p_conversation_id,actor,tray,version_now+1)
        ON CONFLICT(conversation_id,user_id) DO UPDATE SET shortcuts=excluded.shortcuts,version=excluded.version;
    END IF;
  ELSE
    SELECT * INTO shared FROM private.chatroom_customizations WHERE conversation_id=p_conversation_id;
    version_now:=coalesce(shared.version,0);
    theme_key:=coalesce(shared.theme,'default'); emoji_key:=coalesce(shared.quick_emoji,'like'); aliases:=coalesce(shared.nicknames,'{}'::jsonb);
    IF p_action='theme' THEN
      IF jsonb_typeof(p_value)<>'string' OR p_value#>>'{}' NOT IN ('default','ocean','violet','rose','teal','twilight') THEN
        RAISE EXCEPTION 'Invalid conversation theme' USING ERRCODE='22023'; END IF;
      theme_key:=p_value#>>'{}';
    ELSIF p_action='emoji' THEN
      IF jsonb_typeof(p_value)<>'string' OR p_value#>>'{}' NOT IN ('love','laugh','wow','sad','angry','like','celebrate','thanks','check','clap','fire','think') THEN
        RAISE EXCEPTION 'Invalid conversation emoji' USING ERRCODE='22023'; END IF;
      emoji_key:=p_value#>>'{}';
    ELSE
      IF jsonb_typeof(p_value)<>'object' OR jsonb_typeof(p_value->'nickname') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'Invalid conversation nickname' USING ERRCODE='22023'; END IF;
      alias_id:=(p_value->>'id')::uuid; alias_value:=btrim(p_value->>'nickname');
      IF alias_id IS NULL OR char_length(alias_value)>80 OR alias_value ~ '[[:cntrl:]]' THEN
        RAISE EXCEPTION 'Invalid conversation nickname' USING ERRCODE='22023'; END IF;
      IF NOT EXISTS(SELECT 1 FROM private.chatroom_participants p WHERE p.conversation_id=p_conversation_id AND p.user_id=alias_id AND p.active AND private.chatroom_active_account(p_workspace_id,p.user_id)) THEN
        RAISE EXCEPTION 'Participant unavailable' USING ERRCODE='42501'; END IF;
      aliases:=CASE WHEN alias_value='' THEN aliases-alias_id::text ELSE jsonb_set(aliases,ARRAY[alias_id::text],to_jsonb(alias_value)) END;
    END IF;
    changed:=theme_key IS DISTINCT FROM coalesce(shared.theme,'default') OR emoji_key IS DISTINCT FROM coalesce(shared.quick_emoji,'like') OR aliases IS DISTINCT FROM coalesce(shared.nicknames,'{}'::jsonb);
    IF changed THEN
      IF version_now<>p_expected_version THEN RAISE EXCEPTION 'Customization changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
      INSERT INTO private.chatroom_customizations VALUES(p_conversation_id,theme_key,emoji_key,aliases,version_now+1)
        ON CONFLICT(conversation_id) DO UPDATE SET theme=excluded.theme,quick_emoji=excluded.quick_emoji,nicknames=excluded.nicknames,version=excluded.version;
    END IF;
  END IF;
  IF changed THEN
    SELECT last_sequence INTO STRICT last_seq FROM private.chatroom_conversations WHERE id=p_conversation_id;
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p WHERE p.conversation_id=p_conversation_id
      AND p.active AND NOT p.hidden AND private.chatroom_active_account(p_workspace_id,p.user_id)
      AND (p_action<>'shortcuts' OR p.user_id=actor)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,'kind','customization','sequence',last_seq),
        'chatroom-change','chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN private.chatroom_customization_json(p_workspace_id,p_conversation_id,actor)||jsonb_build_object('changed',changed);
END $$;
REVOKE ALL ON FUNCTION public.chatroom_get_customization_v1(uuid,uuid),public.chatroom_set_customization_v1(uuid,uuid,text,jsonb,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_get_customization_v1(uuid,uuid),public.chatroom_set_customization_v1(uuid,uuid,text,jsonb,bigint) TO authenticated;
COMMIT;
