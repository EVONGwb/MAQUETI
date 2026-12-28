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

Google necesita configuración adicional en Supabase: activar Google en Authentication > Sign In / Providers y añadir las credenciales OAuth del proyecto. Después configura `VITE_GOOGLE_CLIENT_ID` en local y en Vercel. Sin esa configuración, la entrada por email sigue disponible y Google se muestra como pendiente.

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
