# Publicación de Kizuna en Google Play

## Build para Play

El canal de GitHub sigue produciendo un APK. Para Google Play usa el perfil `play-store`, que produce un Android App Bundle:

```bash
cd mobile
eas build -p android --profile play-store --non-interactive --wait
```

Antes del primer release, confirma en Play Console que el paquete `com.kizunatracker.app` ya está creado y que Play App Signing usa la clave de firma que permite actualizar las instalaciones distribuidas fuera de Play. El siguiente build usa la versión `1.1.4` y `versionCode` 10; verifica que 10 sea superior al último publicado.

## Kizuna Plus

- ID de suscripción: `kizuna_plus`.
- Planes base: `monthly` y `annual`.
- Configura en ambos planes una oferta de prueba gratis de un mes para nuevos suscriptores. Play verifica elegibilidad; el paywall muestra el precio localizado posterior a la prueba.
- El acceso Plus amplía las estadísticas de 12 meses a 3 años, desbloquea 13 colores y exporta check-ins a CSV.
- La app abre Google Play Billing con `expo-iap`. El servidor valida cada token con Google Play Developer API, vincula la compra a la cuenta Kizuna y guarda solo el hash del token. Pub/Sub RTDN debe llamar a `/api/play/rtdn` con autenticación OIDC.
- Variables de producción: `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `GOOGLE_PLAY_PACKAGE_NAME`, `PLAY_PUBSUB_AUDIENCE` y `PLAY_PUBSUB_SERVICE_ACCOUNT_EMAIL`. La cuenta de servicio necesita permiso para consultar compras y suscripciones.
- Crea el tópico Pub/Sub y la suscripción push con OIDC, y configura la audiencia exactamente igual que `PLAY_PUBSUB_AUDIENCE`.
- La prueba gratis se renueva automáticamente al precio local mostrado por Google Play. La ficha debe explicar elegibilidad, renovación y cancelación.

## Bloqueos antes de producción

- [ ] Completar la ficha de Play Console, clasificación de contenido, Data safety, instrucciones de acceso para revisión y declaración de eliminación de cuentas.
- [x] Publicar una URL externa para solicitar la eliminación de cuenta: `/eliminar-cuenta`; la app y la web ofrecen el borrado en Perfil > Ajustes.
- [x] Publicar el correo de contacto: `paukohc@proton.me`.
- [ ] Completar las pruebas de instalación y actualización del APK/AAB en Android: login, borrar cuenta, cámara, gimnasio/ubicación, notificaciones, widget, compra y restauración de compra.
- [ ] Confirmar los requisitos de prueba de la cuenta Play Console. Las cuentas personales creadas después del 13 de noviembre de 2023 requieren una prueba cerrada de 12 testers durante 14 días consecutivos.
- [ ] Crear el producto y los planes/ofertas en Play Console, configurar la service account y RTDN, probar compras/renovaciones/cancelaciones/reembolsos con licencia y completar la prueba de compra.
- [ ] No iniciar la prueba cerrada hasta que el AAB, la ficha, la política de privacidad y los flujos de soporte estén completos.

## Datos a declarar

Revisar Data safety con el inventario real de la app antes de enviarla: correo, nombre, fecha de nacimiento y username de la cuenta; hábitos y registros; fotos de prueba; información que el usuario publica o comparte con amigos/grupos; tokens de notificaciones; ubicación puntual usada solo para confirmar cercanía al gimnasio; y estado/fecha de vencimiento de la suscripción. Las coordenadas del chequeo de gimnasio no se persisten en la base de datos. Google Play procesa el pago; Kizuna guarda el hash del token de compra, no el token original.

Este documento es una lista de trabajo, no sustituye las declaraciones y formularios de Play Console.
