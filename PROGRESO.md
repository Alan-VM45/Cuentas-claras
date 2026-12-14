# Progreso de Cuentas Claras

## Completado

- Etapa 1: autenticación, hogares e invitaciones, cuentas, Firebase, reglas iniciales y PWA.
- Etapa 2: navegación inferior, instalación PWA, tema claro/oscuro/sistema, movimientos CRUD con filtros y categorías editables.
- Etapa 3: Inicio mensual con saldos y últimos movimientos; gráficos de ingresos/gastos de 12 meses, categorías y tarjetas.
- Etapa 4: presupuestos por categoría con indicadores al 80% y sobre 100%; metas de ahorro con historial de aportes por miembro.
- Etapa 5: cierre/vencimiento y ciclo de tarjetas; cuotas con cargos mensuales idempotentes; cálculo de deudas compartidas y settlements; recordatorios con descarga ICS.
- Etapa 6: plantillas recurrentes con registro mensual idempotente y proyección de 3/6/12 meses incluyendo recurrencias, cuotas futuras y promedios variables.
- Etapa 7: exportación mensual a XLSX/PDF e importación CSV/XLSX con vista previa y validación por fila.
- Etapa 8: carga de comprobantes a Cloudinary desde cámara, galería o PDF; compresión local, límite de 10 MB, miniaturas, vista ampliada y desvinculación sin borrar archivos remotos.
- Etapa 9: notificaciones push (FCM + notificador en GitHub Actions, sin plan Blaze): resumen de movimientos de otros integrantes cada 15–30 min, vencimientos diarios e inactividad, con preferencias por usuario.

## Pendiente

- Publicar reglas de Firestore y hosting con los comandos indicados al usuario.
- Notificaciones: crear la cuenta de servicio, cargarla como secreto `FIREBASE_SERVICE_ACCOUNT` en GitHub y hacer push (ver README).

## Validación

- `npm run build` completado en etapas 2–8.
- La publicación de reglas y hosting queda para el cierre solicitado.
