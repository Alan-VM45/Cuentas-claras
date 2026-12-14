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

La app manda avisos a la barra de notificaciones del teléfono, aunque esté cerrada. Funciona en el **plan gratuito (Spark)**: no usa Cloud Functions, sino un script que GitHub Actions corre gratis cada 15 minutos.

| Aviso | Cuándo |
| --- | --- |
| 💸 Movimientos nuevos | Cada 15–30 minutos, un resumen de lo que cargaron los otros integrantes del hogar (solo movimientos cargados a mano; no cuotas automáticas, gastos fijos ni importaciones). |
| 🔔 Vencimientos | Una vez por día, desde las 9:00: recordatorios sin marcar, vencimiento de tarjetas y gastos fijos del mes sin registrar. Avisa N días antes (configurable), el día anterior y el mismo día. |
| 📝 Inactividad | Una vez por día, desde las 20:30, si pasaron 3 días sin abrir la app (se repite cada 7 días). |

Cada usuario lo activa por dispositivo en **Más → Ajustes → Notificaciones** y elige qué avisos recibir.

### Cómo funciona

- **Frontend:** `src/services/notificationService.ts` pide permiso, obtiene el token de Firebase Cloud Messaging y lo guarda en `users/{uid}/pushTokens/{token}`. Las preferencias y la última actividad van en `users/{uid}/notificationSettings/main`. Los movimientos cargados a mano guardan `createdAt`.
- **Service worker:** `src/sw.ts` reemplaza al que generaba vite-plugin-pwa (estrategia `injectManifest`). Mantiene el precache offline, recibe los push y muestra la notificación; al tocarla abre la pantalla correspondiente.
- **Notificador:** `notifier/src/index.ts` usa `firebase-admin` con una cuenta de servicio. Lo ejecuta `.github/workflows/notificaciones.yml` cada 15 minutos. Guarda su estado en `notifier/state` (Firestore) y borra tokens vencidos.

Costo: GitHub Actions es gratis en repositorios públicos, FCM es gratis y cada pasada lee unas pocas decenas de documentos (muy por debajo de las 50.000 lecturas diarias gratis de Firestore).

### Puesta en marcha (una sola vez)

1. **Clave VAPID:** Firebase Console → Configuración del proyecto → Cloud Messaging → *Certificados push web* → *Generar par de claves*. Copiar la clave pública en `.env`:

   ```
   VITE_FIREBASE_VAPID_KEY=BExxxx...
   ```

2. **Cuenta de servicio:** Firebase Console → Configuración del proyecto → *Cuentas de servicio* → *Generar nueva clave privada*. Se descarga un `.json`. **Es secreto: no lo subas al repositorio.**
3. **Secreto en GitHub:** en el repositorio, *Settings → Secrets and variables → Actions → New repository secret*. Nombre `FIREBASE_SERVICE_ACCOUNT`, valor: el contenido completo del `.json`. Después se puede borrar el archivo descargado.
4. **Publicar** (hosting y reglas; funciona en plan Spark):

   ```powershell
   npm run build
   firebase deploy --only firestore:rules,hosting
   ```

5. **Subir el workflow:** hacer push a `main` para que GitHub empiece a correr `.github/workflows/notificaciones.yml`.

### Probar

- El service worker no corre con `npm run dev`; para probar notificaciones usar `npm run build` y `npm run preview`, o directamente la versión publicada.
- **Android:** funciona en Chrome, instalada o no (instalada se ve mejor).
- **iPhone/iPad:** requiere iOS 16.4 o superior y la app **agregada a la pantalla de inicio** desde Safari; abrirla desde ese ícono y activar las notificaciones ahí.
- Para correr el notificador sin esperar: GitHub → *Actions* → *Notificaciones push* → *Run workflow*. La opción *force* manda los vencimientos o el aviso de inactividad en el momento.
- Los logs de cada pasada se ven en esa misma pestaña de *Actions*.
- GitHub pausa los workflows programados de repositorios públicos sin actividad durante 60 días; si pasa, avisa por mail y se reactiva desde *Actions* con un clic.
