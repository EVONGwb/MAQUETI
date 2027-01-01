// Run from the repository with @electric-sql/pglite available to Node.
const { PGlite } = require("@electric-sql/pglite");
const fs = require("node:fs");
const path = require("node:path");

async function run() {
  const db = new PGlite();
  try {
    await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema storage;
grant usage on schema auth to authenticated, anon;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql as 'select null::jsonb';
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
create publication supabase_realtime;
set maqueti.test_storage='mock';`);
    const migrations = path.join(__dirname, "../migrations");
    for (const name of fs.readdirSync(migrations).filter(n => n.endsWith(".sql")).sort()) {
      await db.exec(fs.readFileSync(path.join(migrations, name), "utf8"));
    }
    await db.exec(fs.readFileSync(path.join(__dirname, "account_closure.local.sql"), "utf8"));
    console.log("Account closure tests passed");
    await db.exec(fs.readFileSync(path.join(__dirname, "editors.local.sql"), "utf8"));
    console.log("Editor tests passed");
    await db.exec(fs.readFileSync(path.join(__dirname, "audit.local.sql"), "utf8"));
    await db.exec(fs.readFileSync(path.join(__dirname, "promotions.local.sql"), "utf8"));
    await db.exec(fs.readFileSync(path.join(__dirname, "campaign-cleanup.local.sql"), "utf8"));
    await db.exec(fs.readFileSync(path.join(__dirname, "muni.local.sql"), "utf8"));
    console.log("Manual payments tests passed");
    console.log("Audit and campaign cleanup tests passed");
    await db.exec(fs.readFileSync(path.join(__dirname, "offers.local.sql"), "utf8"));
    console.log("Offer tests passed");
    if (process.argv.includes("--marketplace")) {
      console.time("200 simulated profiles");
      await db.exec(fs.readFileSync(path.join(__dirname, "marketplace.local.sql"), "utf8"));
      console.timeEnd("200 simulated profiles");
    }
  } finally {
    await db.close();
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
