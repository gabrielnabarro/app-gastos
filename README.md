# App Gestor de gastos

## Variables de seguridad requeridas

Configurar en Vercel:

- `CRON_SECRET`: secreto aleatorio obligatorio para `/api/card-payment-reminders`.
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

Configurar en Supabase Edge Functions:

- `GEMINI_API_KEY`
- `ALLOWED_APP_ORIGIN`: origen exacto publicado, por ejemplo `https://tu-dominio.vercel.app`.

Antes de desplegar ejecutar todas las migraciones de `supabase/migrations`, especialmente `20261230_security_hardening.sql`. Nunca publicar la service-role key ni claves privadas en el repositorio.
