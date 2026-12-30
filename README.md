# Mis Gastos

Aplicación web y móvil para controlar gastos personales, categorías, tarjetas de crédito, gastos fijos y reportes mensuales. Construida con Expo, React Native, Expo Router y Supabase.

[![Expo](https://img.shields.io/badge/Expo-SDK%2052-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.76-61DAFB?logo=react&logoColor=111111)](https://reactnative.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Web-000000?logo=vercel&logoColor=white)](https://vercel.com/)

## Funcionalidades

- Gastos diarios con categoría y medio de pago
- Gastos fijos mensuales
- Tarjetas de crédito y fechas de vencimiento
- Resúmenes y reportes por mes
- Exportación de reportes a Excel
- Inicio de sesión con correo y Google
- Registro de gastos por voz con IA
- Notificaciones web push
- Aplicación PWA instalable en iPhone
- Diseño adaptado para móvil y escritorio

## Requisitos

Instalá antes de comenzar:

- [Node.js](https://nodejs.org/) 20 o superior
- npm
- Una cuenta de [Supabase](https://supabase.com/)
- Opcional: una cuenta de [Vercel](https://vercel.com/)
- Opcional: Android Studio o Xcode para compilaciones nativas
- Opcional: Supabase CLI

Para iOS también necesitás macOS y acceso a Apple Developer para compilaciones y publicación.

## Inicio rápido

### 1. Descargar el proyecto

```bash
git clone https://github.com/TU-USUARIO/TU-REPOSITORIO.git
cd TU-REPOSITORIO
npm install
```

Si descargaste un ZIP, descomprimilo y abrí una terminal dentro de la carpeta.

### 2. Crear tu propio proyecto Supabase

Creá un proyecto nuevo desde el panel de Supabase. No reutilices las credenciales privadas ni los datos de otro usuario.

Necesitarás:

- Project URL
- Publishable or anon key
- Service role key solamente para herramientas administrativas y Vercel
- Gemini API key solamente si vas a usar gastos por voz

> La publishable key puede estar en el cliente. La service role key, las claves VAPID privadas y la clave de Gemini deben permanecer secretas.

### 3. Aplicar las migraciones

Las migraciones están en `supabase/migrations`.

Con Supabase CLI:

```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push
```

También podés ejecutar manualmente los archivos SQL desde el SQL Editor de Supabase, en orden por fecha.

La migración `20261230_security_hardening.sql` crea RLS y cuotas para gastos fijos, pagos de tarjetas y uso de voz. Ejecutala obligatoriamente.

### 4. Crear el archivo de entorno

Creá un archivo `.env` en la raíz del proyecto:

```env
EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_PUBLISHABLE_O_ANON_KEY
EXPO_PUBLIC_VAPID_PUBLIC_KEY=TU_VAPID_PUBLICA
```

`.env` está ignorado por Git y no debe subirse al repositorio.

Para utilizar las notificaciones web generá claves VAPID propias:

```bash
npm run generate:vapid
```

### 5. Ejecutar en web

```bash
npm run web
```

Abrí la dirección que muestra Expo, normalmente:

```text
http://localhost:8081
```

También podés iniciar sin forzar una plataforma:

```bash
npm start
```

### 6. Ejecutar en Android

```bash
npm run android
```

Requisitos:

- Android Studio
- Emulador o dispositivo físico con depuración habilitada
- Un desarrollo build si usás módulos nativos

### 7. Ejecutar en iPhone

```bash
npm run ios
```

Esto requiere macOS y Xcode.

## Instalar como PWA en iPhone

1. Desplegá o ejecutá la versión web.
2. Abrí la dirección desde Safari.
3. Tocá Compartir.
4. Elegí Agregar a pantalla de inicio.

Para generar una PWA desplegada en producción, configurá HTTPS y la misma URL dentro de `ALLOWED_APP_ORIGIN`.

## Desplegar en Vercel

### 1. Importar el repositorio

Importá el proyecto desde GitHub en Vercel y seleccioná:

- Framework: Other o Expo
- Build command: `npx expo export --platform web`
- Output directory: `dist`

El proyecto ya incluye `vercel.json` y `dist` puede regenerarse en cada despliegue.

### 2. Configurar variables públicas

En Vercel, Settings > Environment Variables:

```env
EXPO_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_PUBLISHABLE_O_ANON_KEY
EXPO_PUBLIC_VAPID_PUBLIC_KEY=TU_VAPID_PUBLICA
```

### 3. Configurar las variables privadas

Estas no deben empezar con `EXPO_PUBLIC_`:

```env
SUPABASE_URL=https://TU-PROYECTO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=TU_SERVICE_ROLE_KEY
VAPID_PUBLIC_KEY=TU_VAPID_PUBLICA
VAPID_PRIVATE_KEY=TU_VAPID_PRIVADA
VAPID_SUBJECT=mailto:tu-correo@example.com
CRON_SECRET=UN_SECRETO_ALEATORIO_LARGO
```

Generá el secreto del cron con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`CRON_SECRET` protege el endpoint `/api/card-payment-reminders`. El cron no debe ejecutarse sin esta configuración.

## Configurar gastos por voz

### 1. Crear la clave Gemini

Creá una clave de Gemini en Google AI Studio y guardala solamente en Supabase como secreto de Edge Function:

```bash
npx supabase secrets set GEMINI_API_KEY=TU_CLAVE_GEMINI
```

### 2. Permitir el dominio correcto

```bash
npx supabase secrets set ALLOWED_APP_ORIGIN=https://tu-dominio.vercel.app
```

Para desarrollo local podés agregar varios dominios separados por comas:

```text
http://localhost:8081,http://localhost:19006
```

### 3. Desplegar la Edge Function

```bash
npx supabase functions deploy process-voice-expense --project-ref TU_PROJECT_REF
```

La función valida la sesión, limita el tamaño de la solicitud y aplica cuotas por usuario.

## Compilaciones nativas con EAS

Instalar EAS CLI:

```bash
npm install --global eas-cli
eas login
eas build:configure
```

Ejemplos:

```bash
eas build --platform android --profile preview
eas build --platform ios --profile preview
eas build --platform all --profile production
```

Las claves públicas pueden cargarse en EAS como variables de entorno. Las claves privadas deben permanecer en Supabase o Vercel.

## Comandos disponibles

| Comando | Uso |
|---|---|
| `npm start` | Iniciar Expo |
| `npm run web` | Ejecutar en navegador |
| `npm run android` | Ejecutar en Android |
| `npm run ios` | Ejecutar en iOS |
| `npm run lint` | Ejecutar ESLint |
| `npm run generate:vapid` | Generar claves VAPID |
| `npx expo export --platform web` | Crear build web estático |
| `npx tsc --noEmit` | Verificar tipos |

## Seguridad

- Ejecutá todas las migraciones antes de usar la aplicación.
- No subas `.env`, `.env.local` ni claves privadas.
- No expongas `SUPABASE_SERVICE_ROLE_KEY` en código Expo.
- No expongas `VAPID_PRIVATE_KEY` en variables `EXPO_PUBLIC_*`.
- Usá un proyecto Supabase propio para cada instalación pública.
- Revisá que las tablas tengan RLS antes de habilitar registro público.
- Configurá límites y alertas de presupuesto en Supabase, Gemini y Vercel.
- Cambiá las claves si alguna fue compartida o expuesta accidentalmente.

## Solución de problemas

### La aplicación no conecta con Supabase

Verificá:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Que el proyecto Supabase siga activo
- Que las migraciones estén aplicadas
- Que reiniciaste Expo después de modificar `.env`

### No aparecen gastos o categorías

Verificá que el usuario tenga una sesión activa y que las políticas RLS permitan consultar sus datos.

### La voz no funciona

Verificá:

- Permisos de micrófono
- `GEMINI_API_KEY`
- `ALLOWED_APP_ORIGIN`
- La Edge Function desplegada
- Límites diarios y horarios por usuario

### Las notificaciones no llegan

Verificá:

- HTTPS
- Permisos del navegador
- `EXPO_PUBLIC_VAPID_PUBLIC_KEY`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `CRON_SECRET`
- Que el cron esté activo en Vercel

## Licencia

Consultá el archivo [LICENSE](LICENSE) antes de distribuir una copia modificada o usar el proyecto comercialmente.
