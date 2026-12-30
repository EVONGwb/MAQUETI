// Support only, after validating identity. Never put the service key in Vite.
// Preview: node supabase/close-account.mjs <auth-uuid>
// Execute: repeat with --confirm <verified-email> after reviewing the preview.
import { createRequire } from "node:module";
const { createClient } = createRequire(new URL("../frontend/package.json", import.meta.url))("@supabase/supabase-js");

const [id, flag, email, ...extra] = process.argv.slice(2);
if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id ?? "") ||
    (flag !== undefined && (flag !== "--confirm" || !email || extra.length))) {
  throw new Error("Indica el UUID de Auth y, solo para ejecutar, --confirm correo");
}

const url = "https://jmarhqzsvidibhrvcomm.supabase.co";
const client = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});
function checked({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}
const { user } = checked(await client.auth.admin.getUserById(id));
const profile = checked(await client.from("profiles").select("email,is_admin")
  .eq("auth_user_id", id).single());
if (profile.is_admin || !user.email_confirmed_at || !user.email ||
    user.email.toLowerCase() !== profile.email.toLowerCase() ||
    (flag && email.toLowerCase() !== user.email.toLowerCase())) {
  throw new Error("Cuenta protegida o identidad sin verificar");
}

const files = async () => checked(await client.rpc("closure_files", { account_id: id }));
let batch = await files();
console.log("Cuenta:", id, "Archivos en el primer lote:", batch.length);
console.log("Incluye perfil, tienda, anuncios, promociones y chats completos con sus adjuntos.");
if (!flag) {
  console.log("Simulación. No se ha eliminado nada.");
  process.exit(0);
}

// A failed batch leaves the Auth account intact. Retry with the same verified UUID.
while (batch.length) {
  for (const bucket of new Set(batch.map(row => row.bucket))) {
    const paths = batch.filter(row => row.bucket === bucket).map(row => row.object_path);
    if (paths.some(path => !path || path.split("/").some(part => !part || part === "." || part === ".."))) {
      throw new Error("Ruta no válida: revisar manualmente");
    }
    checked(await client.storage.from(bucket).remove(paths));
  }
  const next = await files();
  if (next.some(row => batch.some(prev => row.bucket === prev.bucket && row.object_path === prev.object_path))) {
    throw new Error("Quedan archivos del lote anterior. Cierre detenido.");
  }
  batch = next;
}
checked(await client.auth.admin.deleteUser(id, false));
console.log("Cierre completado.");
