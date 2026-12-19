-- Disposable only: storage and inventory surfaces the request-controls migration touches.
CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage,private TO authenticated;
GRANT SELECT,DELETE ON storage.objects TO authenticated;
DROP POLICY IF EXISTS fixture_read ON storage.objects;
CREATE POLICY fixture_read ON storage.objects FOR SELECT TO authenticated USING(true);
CREATE SCHEMA IF NOT EXISTS inventory;
CREATE TABLE IF NOT EXISTS inventory.purchase_orders(workspace_id uuid,id uuid,context jsonb NOT NULL DEFAULT '{}');
