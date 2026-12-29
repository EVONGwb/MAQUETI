# MAQUETI

Marketplace local para Guinea Ecuatorial. El frontend es React/Vite; Supabase gestiona PostgreSQL, autenticación, almacenamiento y chat en tiempo real. Vercel se conserva como hosting del frontend.

## Desarrollo local

Requisitos: Node.js y npm.

1. Instala las dependencias del frontend:

```bash
npm --prefix frontend install
```

2. Copia `frontend/.env.example` a `frontend/.env.local` y completa la URL y la clave publishable de tu proyecto Supabase. `.env.local` está excluido de Git.

3. Arranca la web:

```bash
npm --prefix frontend run dev
```

Las migraciones versionadas están en `supabase/migrations/`.

## Supabase

El proyecto MAQUETI usa el plan gratuito y está separado de MIS_FINANZAS. Se migraron el esquema, políticas RLS, Storage, Realtime y los datos disponibles. La copia de MongoDB se mantiene intacta como respaldo; no borres Mongo ni Render hasta verificar la transición completa.

Para que las cuentas antiguas se enlacen con sus datos, deben crear acceso en Supabase con el mismo correo y verificarlo. Mantén activada la confirmación de correo. El enlace se hace solo después de confirmar la dirección; los hashes antiguos no se exponen al navegador.

Para el registro público y la recuperación de contraseña configura [SMTP en Supabase](https://supabase.com/docs/guides/auth/auth-smtp). El servidor por defecto solo envía al equipo del proyecto. En Authentication > URL Configuration, Site URL debe ser `https://maqueti.vercel.app`. No desactives la confirmación ni uses comodines para permitir redirecciones.

1. En [Brevo Gratis](https://help.brevo.com/hc/es/articles/208580669-FAQ-Cu%C3%A1les-son-los-l%C3%ADmites-del-plan-Gratis), verifica el remitente y genera una clave SMTP exclusiva para MAQUETI. Desactiva el seguimiento de enlaces en los correos de autenticación.
2. En Supabase > Authentication > Emails > SMTP, introduce el remitente verificado, nombre MAQUETI y los [datos SMTP de Brevo](https://help.brevo.com/hc/es/articles/7924908994450-Enviar-emails-transaccionales-con-Brevo-SMTP) (servidor, puerto 587, usuario SMTP y clave SMTP). No uses la contraseña de tu cuenta ni una clave de API. Guarda estos secretos únicamente en el panel del proveedor.
3. Antes del lanzamiento, verifica el registro y la recuperación con un correo propio externo al equipo. Prueba también el cierre de sesión y el chat con dos cuentas de prueba, sin usar datos de clientes.

Google solo se muestra si está habilitado en Supabase > Authentication > Sign In / Providers y existe `VITE_GOOGLE_CLIENT_ID` en el frontend. El secreto OAuth va solo en Supabase.

Pruebas locales desde la raíz: `node --test frontend/tests/phase1.test.mjs` y `npm --prefix frontend run build`.

## Vercel

Vercel sigue alojando únicamente el frontend. Configuración de compilación:

- Root Directory: `frontend`
- Build Command: `npm run build`
- Output Directory: `dist`

Variables del frontend:

```text
VITE_SUPABASE_URL=https://jmarhqzsvidibhrvcomm.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=...
VITE_GOOGLE_CLIENT_ID=...
```

No se ha hecho `git push` ni se ha desplegado ningún cambio en Vercel.

## Respaldo temporal

El backend Express y MongoDB se conservan en el repositorio para recuperación mientras se prueban acceso, publicación, tiendas y chat en Supabase. La app actual ya no los usa en sus flujos activos. No guardes claves de servicio Supabase en el frontend ni en variables `VITE_*`.
