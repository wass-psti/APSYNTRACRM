-- Synthetic Storage schema for the isolated Chatroom PostgreSQL test only.
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint);
CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL REFERENCES storage.buckets(id),name text NOT NULL,
  owner_id text,metadata jsonb,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO authenticated,anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated,anon;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE FUNCTION storage.allow_any_operation(operations text[]) RETURNS boolean
LANGUAGE sql STABLE AS $$ SELECT current_setting('app.storage_operation',true)=ANY(operations) $$;
-- Exercise the real-world cross-bucket permissive-policy interaction.
CREATE POLICY fixture_legacy_broad_storage ON storage.objects FOR ALL TO authenticated,anon
  USING (true) WITH CHECK (true);
INSERT INTO storage.buckets VALUES ('unrelated-fixture','unrelated-fixture',false,50000);
