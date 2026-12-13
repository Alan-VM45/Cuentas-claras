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