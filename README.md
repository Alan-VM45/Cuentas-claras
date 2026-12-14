# Cuentas Claras

PWA mobile-first para administrar las finanzas del hogar. La etapa 1 incluye autenticación, hogares compartidos por invitación, cuentas y reglas de Firestore. React y los hooks usan Firebase exclusivamente a través de `src/services/`.

## Preparación local

1. Instalar dependencias del proyecto:

   ```powershell
   npm install
   ```

2. Completar `.env` con la configuración de Firebase (las variables ya están preparadas para el proyecto indicado). No subir `.env` al repositorio; `.env.example` sirve como plantilla.
3. En Firebase Console, habilitar Authentication > Sign-in method > Email/Password y crear la base de datos de Firestore.
4. Iniciar y verificar:

   ```powershell
   npm run dev
   npm run build
   ```

## Firebase CLI y publicación

Los iconos PNG se generan desde `public/logo.svg` con:

```powershell
npm run icons:generate
```

La app ya tiene configurados Hosting, Firestore Rules e índices; no hace falta ejecutar `firebase init`. Firebase SDK y Firebase CLI ya están instalados en este entorno. Si la CLI no se reconoce al abrir una terminal nueva, verificá el PATH de npm global con `npm config get prefix`.

El único paso de autenticación manual es:

```powershell
firebase login
```

Después de completar el login en el navegador, para publicar solo las reglas:

```powershell
firebase deploy --only firestore:rules
```

Para publicar la aplicación web:

```powershell
npm run build
firebase deploy --only hosting
```

Antes del primer deploy, habilitar Email/Password en Firebase Authentication y crear la base de datos de Firestore.
## Notificaciones push

La app manda avisos a la barra de notificaciones del teléfono, aunque esté cerrada:

| Aviso | Cuándo | Lo envía |
| --- | --- | --- |
| 🔔 Vencimientos | Todos los días a las 9:00: recordatorios sin marcar, vencimiento de tarjetas y gastos fijos del mes sin registrar. Avisa N días antes (configurable), el día anterior y el mismo día. | `dailyDueReminders` |
| 💸 Movimiento nuevo | Cuando otro integrante del hogar carga un gasto o ingreso (máximo uno cada 2 minutos, sin cuotas automáticas ni importaciones viejas). | `notifyNewTransaction` |
| 📝 Inactividad | A las 20:30, si pasaron 3 días sin abrir la app (se repite cada 7 días). | `inactivityNudge` |

Cada usuario lo activa por dispositivo en **Más → Ajustes → Notificaciones** y elige qué avisos recibir.

### Cómo funciona

- **Frontend:** `src/services/notificationService.ts` pide permiso, obtiene el token de Firebase Cloud Messaging y lo guarda en `users/{uid}/pushTokens/{token}`. Las preferencias y la última actividad van en `users/{uid}/notificationSettings/main`.
- **Service worker:** `src/sw.ts` reemplaza al que generaba vite-plugin-pwa (estrategia `injectManifest`). Mantiene el precache offline y además recibe los push y muestra la notificación; al tocarla abre la pantalla correspondiente.
- **Backend:** `functions/src/index.ts` (Cloud Functions v2) envía los avisos con `firebase-admin` y borra tokens vencidos.

### Puesta en marcha (una sola vez)

1. **Clave VAPID:** Firebase Console → Configuración del proyecto → Cloud Messaging → *Certificados push web* → *Generar par de claves*. Copiar la clave pública en `.env`:

   ```
   VITE_FIREBASE_VAPID_KEY=BExxxx...
   ```

2. **Plan Blaze:** Cloud Functions y las tareas programadas requieren el plan Blaze (pago por uso). Con el uso de una familia queda dentro de la cuota gratuita, pero conviene configurar una alerta de presupuesto.
3. **Región:** revisar en Firestore → *Ubicación* dónde está la base. Si no es `us-central1`/`nam5`, cambiar la constante `REGION` en `functions/src/index.ts` (por ejemplo `southamerica-east1`).
4. **Dependencias:**

   ```powershell
   npm install
   npm --prefix functions install
   ```

5. **Publicar todo:**

   ```powershell
   npm run build
   firebase deploy --only firestore:rules,functions,hosting
   ```

### Probar

- El service worker no corre con `npm run dev`; para probar notificaciones usar `npm run build` y `npm run preview`, o directamente la versión publicada.
- **Android:** funciona en Chrome, instalada o no (instalada se ve mejor).
- **iPhone/iPad:** requiere iOS 16.4 o superior y la app **agregada a la pantalla de inicio** desde Safari; abrirla desde ese ícono y activar las notificaciones ahí.
- Para disparar un vencimiento sin esperar a las 9:00: Google Cloud Console → Cloud Scheduler → `firebase-schedule-dailyDueReminders-…` → *Forzar ejecución*.
- Logs: `firebase functions:log`.
