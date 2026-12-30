# Valdiclean Sneakers · App de agendamiento

App web mobile-first (PWA) + lista para APK con Capacitor, para agendar la limpieza de zapatillas de **Valdiclean Sneakers** (@valdiclean_sneakers), Valdivia.

**Stack:** React 18 + Vite + TypeScript + Tailwind CSS + Lucide Icons · jsPDF + QR · Capacitor 7.

## Funciones
- **Reserva en 4 pasos:** Zapatillas → Fecha → Datos → Confirmar, con total siempre visible.
- **Carrito por par:** servicio base + extras múltiples + nota (ej. "Air Force 1 blancas"). Editar, duplicar y quitar.
- **Calendario con cupos en tiempo real:** 5 pares por día de trabajo. Muestra `3/5`, "Lleno" en rojo, y bloquea días sin cupos suficientes para N pares.
- **Ciclo de 3 días:** T-1 Recepción → T Limpieza → T+1 Entrega, con bloque horario para recepción y entrega. Los días cerrados (domingo por defecto) se saltan: si T es lunes, la recepción es el sábado.
- **Club Valdiclean (5º pedido gratis):** cada pedido entregado suma 1 sello; con 4 pedidos completados, el **5º pedido trae 1 limpieza gratis** (la limpieza de 1 par en cualquier tipo de zapatilla; el dueño puede incluir los extras de ese par en Ajustes). El pedido que canjea no suma sello. Si se cancela, el canje se devuelve. En el panel → Clientes: validar/quitar pedidos completados, marcar canje (queda en el historial con fecha) u otorgar uno de cortesía.
- **Comprobante PDF** con logo, fechas, tabla por par, totales, sellos y QR del ID (`VC-2026-0042`).
- **Resumen por WhatsApp** pre-armado al número del negocio.
- **Panel del dueño** (`#admin`, PIN demo `1234`): agenda diaria agrupada en Recepción / Limpieza (x/5) / Entrega, cambio de estados, pagado/por cobrar, ingresos del día, búsqueda de pedidos y clientes, sumar o quitar sellos, ajustes (capacidad, días cerrados, PIN, WhatsApp) y exportar/importar JSON.
- **Pack 3+ pares (-15%):** con 3, 4, 5 o más pares se aplica 15% automático.
- **Precios — `calculateOrderPricing` (`src/lib/pricing.ts`)**, única función usada por carrito, vista previa, PDF, WhatsApp y panel:
  1. `subtotalBruto` = Σ (servicio base + extras)
  2. `descuentoFidelidad` = servicio base de menor monto si se canjea el 5º pedido
  3. `baseTrasFidelidad = max(0, subtotalBruto − descuentoFidelidad)`
  4. `descuentoPack15 = round(baseTrasFidelidad × 0,15)` si hay 3+ pares
  5. `totalFinal = max(0, baseTrasFidelidad − descuentoPack15)`

  Verifícalo con `npm run test:pricing` (2, 3 y 5 pares, canje del 5º pedido, con y sin extras).
- **Instagram:** en "Tus Datos" el cliente puede dejar `@usuario` (se normaliza a minúsculas y sin espacios). La tarjeta Club Valdiclean se vincula por **WhatsApp o Instagram** (basta uno). El `@usuario` se guarda en la orden, sale en el PDF, en el texto de WhatsApp y en Pedidos/Clientes del panel (con búsqueda por @).
- **Enviar el comprobante:** en el bloque 4 y en la confirmación: **Descargar PDF**, **Compartir PDF** (Web Share con archivos, si el navegador lo permite) y **Copiar resumen + Abrir Instagram** (copia un texto con orden, fechas, puntos, descuentos y estado del Club, y abre `ig.me/m/valdiclean_sneakers`). Instagram no permite adjuntar archivos desde un enlace web, así que el cliente pega el texto y adjunta el PDF descargado. El usuario de Instagram del negocio se cambia en Ajustes.
- **WhatsApp:** enlace `wa.me` estable (`<a target="_blank" rel="noopener noreferrer">`, texto con `encodeURIComponent`), botón **Copiar mensaje** y vista previa desplegable.
- **Últimos resultados (Antes y Después):** carrusel deslizable con barra comparadora, material, extras y botón "Quiero este servicio" que pre-carga ese par en el carrito. Desde el Panel del dueño → **Resultados** puedes agregar, editar, ocultar, reordenar y eliminar casos subiendo fotos desde el celular (se comprimen automáticamente).
- **PWA:** manifest, íconos 192/512 + maskable, apple-touch-icon, theme-color `#0D3B66`, service worker y aviso "Instalar app en tu celular" (Safari iPhone / Chrome Android).

## Logo e íconos
El logo oficial ya está integrado:
- `scripts/logo-original.jpg`: la imagen original enviada.
- `public/logo-valdiclean.png`: logo completo (dibujo + texto) recortado y con fondo blanco; se usa en el splash de Android.
- `scripts/isotipo-src.png`: sólo la zapatilla con el chapoteo, base de todos los íconos chicos.

Si cambias el logo, reemplaza esos archivos y regenera todo:

```bash
npm run icons:brand     # = node scripts/generate-icons.mjs
```

Ese comando crea:
- `public/logo-isotipo.png`: **sólo la zapatilla + salpicaduras**, sin el texto del logo. Se usa en el encabezado, el PDF, el panel del dueño y los íconos, para que no aparezcan mini-textos ilegibles. El nombre "Valdiclean Sneakers" y "LIMPIEZA PROFESIONAL · VALDIVIA" se escriben en HTML al lado del ícono.
  - Por defecto se recorta el 68% superior del logo (donde está la zapatilla). Si tu logo tiene otra distribución: `ISOTIPO_CROP_TOP=0.6 npm run icons:brand`.
  - Si tienes el isotipo oficial por separado, guárdalo como `scripts/isotipo-src.png` y se usará tal cual.
- En `public/`: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (con margen seguro para Android) y `apple-touch-icon.png` (180). La carpeta antigua `public/icons/` se elimina automáticamente.
- `assets/`: fuentes para los íconos y el splash de Android (el splash usa el logo completo, donde el texto sí se lee).

## Fotos de "Últimos resultados"
Las imágenes de ejemplo están en `public/resultados/caso-N-antes.svg` / `caso-N-despues.svg`. Para usar tus fotos tienes dos caminos:
1. **Sin tocar código:** Panel del dueño → Resultados → editar caso → subir foto ANTES y DESPUÉS.
2. **En el código:** copia tus fotos a `public/resultados/` y cambia las rutas en `SEED_RESULTS` (`src/lib/seed.ts`).

Las fotos subidas desde el panel se guardan en el dispositivo (como el resto de los datos). Si el espacio se llena, la app avisa y no guarda; elimina casos antiguos o exporta un respaldo.

## Seguimiento de pedidos y horarios
- **Estados:** Agendado / Pendiente de recepción → Recibido (#29B6D6; interno `avanzando`) → Limpiando (#1B6EC2) → Listo para entrega (#F5B727) → Entregado, más **Atrasado** (exige una nota para el cliente) y Cancelado. Cada cambio queda en `statusHistory` con fecha y hora.
- **Panel → Pedidos:** estado en 1 toque, nota para el cliente, historial y **Avisar por WhatsApp** (o copiar aviso + abrir Instagram si el cliente no dejó teléfono) con el link de seguimiento.
- **Sigue tu pedido** (botón en la home, link `?orden=VC-2026-XXXX` en el PDF/QR, WhatsApp e Instagram): búsqueda por N° de orden, WhatsApp o @instagram; barra de progreso, etapa, última actualización, pares/extras y punto + horario de entrega. Configura la **URL pública** en Ajustes (obligatoria en el APK).
- **Panel → Horarios:** grilla lunes–domingo (Activo/Cerrado), bloques de recepción (T-1) y entrega (T+1) con botón para copiar, plantillas 17:00–20:00 / 09:00–12:00 / 14:00–17:00, punto por defecto por día, **Semana de internado** (17:00–21:00 en 1 clic), tope opcional por bloque (pares u órdenes) y **excepciones por fecha** (día libre o franja especial).
- Si cambias un horario que ya tenía reservas, esas órdenes **no se borran**: quedan con el aviso “Revisar horario con cliente” (filtro en Pedidos).

## Supabase (agenda en línea, opcional)
Sin configurar, todo vive en el dispositivo (localStorage). Con Supabase, los clientes reservan desde sus celulares, el dueño ve todo en su panel y "Sigue tu pedido" se actualiza en vivo.

1. Crea un proyecto en supabase.com.
2. **SQL Editor** → pega y ejecuta `supabase/schema.sql` completo.
3. **Authentication → Users → Add user**: crea tu usuario (correo + contraseña).
4. En el SQL Editor registra ese usuario como dueño:
   ```sql
   insert into vc_owners (user_id) select id from auth.users where email = 'tu-correo@ejemplo.cl';
   ```
5. Copia `.env.example` como `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
6. `npm run build` (y `npx cap sync android` para el APK).
7. Abre el panel del dueño: después del PIN pide tu correo y contraseña. La primera vez, en **Ajustes → Agenda en línea**, toca **Subir datos de este dispositivo**.

Cómo funciona la seguridad:
- Las tablas sólo las lee/escribe el dueño (RLS + tabla `vc_owners`).
- Los clientes usan funciones públicas: `vc_public_config` (horarios y cupos, sin datos de clientes ni PIN), `vc_create_order` (el **servidor** revalida cupos diarios, topes por bloque, días cerrados y el canje del 5º pedido, y asigna el N° de orden), `vc_track` (seguimiento sin teléfono ni pagos) y `vc_customer_card` (primer nombre y sellos).
- Limitaciones a conocer: los precios los calcula la app del cliente (el servidor no los recalcula; revísalos al cobrar) y `vc_track` responde a cualquiera que conozca el N°, el WhatsApp o el @ del cliente.
- Siempre queda copia local y puedes exportar/importar JSON desde Ajustes.

## Pruebas
```bash
npm run typecheck      # tipos
npm test               # precios + horarios/estados + SQL (Postgres embebido)
```

## Datos
Siempre hay una copia en `localStorage` del dispositivo (con datos de ejemplo la primera vez) y respaldo exportable/importable en JSON desde Ajustes. Con Supabase configurado (sección anterior), la fuente de verdad pasa a ser la base en línea: `src/lib/remote.ts` sube cada cambio del dueño y recibe los cambios en tiempo real.

> Sin Supabase, cada celular tiene sus propios datos: los clientes no ven los cupos tomados en otros teléfonos ni pueden seguir su pedido desde otro dispositivo.

## Publicar gratis (GitHub + Vercel o Netlify)
1. Crea un repositorio vacío en GitHub (sin README) y sube el proyecto:
   ```bash
   cd valdiclean
   git init
   git add .
   git commit -m "Valdiclean Sneakers"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/valdiclean.git
   git push -u origin main
   ```
   (`node_modules`, `dist`, `android` y `.env` no se suben: están en `.gitignore`.)
2. **Vercel:** vercel.com → *Add New → Project* → importa el repositorio → *Deploy*. Detecta Vite solo (también está `vercel.json`).
   **Netlify:** app.netlify.com → *Add new site → Import an existing project* → elige el repositorio → *Deploy* (usa `netlify.toml`).
3. Copia la URL que te dan (ej. `https://valdiclean.vercel.app`) y pégala en la app: Panel del dueño → Ajustes → **URL pública**. Así los links “Sigue tu pedido” del PDF y WhatsApp apuntan a tu sitio.
4. (Opcional) Supabase: en Vercel/Netlify agrega las variables de entorno `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` y vuelve a desplegar.

Cada `git push` a `main` vuelve a publicar el sitio automáticamente.

## Generar el APK (Android)
Requisitos: Node 18+, Android Studio (con SDK) y JDK 17+.

```bash
# 1. Instalar dependencias
npm install

# 2. (Opcional) Reemplazar el logo y regenerar isotipo, íconos PWA y fuentes Android
npm run icons:brand

# 3. Compilar la web estática (genera dist/)
npm run build

# 4. Agregar la plataforma Android (sólo la primera vez)
npx cap add android

# 5. Generar íconos y splash de Android desde assets/
npx @capacitor/assets generate --android --iconBackgroundColor '#FFFFFF' --splashBackgroundColor '#0D3B66'

# 6. Copiar la web y los plugins al proyecto Android
npx cap sync android

# 7. Abrir en Android Studio
npx cap open android
```

En Android Studio: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. El APK de prueba queda en
`android/app/build/outputs/apk/debug/app-debug.apk`.
Para publicar en Play Store usa **Build → Generate Signed App Bundle / APK** con tu keystore.

Después de cada cambio en el código: `npm run build && npx cap sync android`.

## Estructura
```
src/
  App.tsx                    encabezado, rutas (#admin), aviso de instalación
  components/                BookingFlow, CartStep, CalendarStep, CustomerStep,
                             SummaryStep, Confirmation, LoyaltyCard, Admin, InstallPrompt
  lib/catalog.ts             servicios, extras y precios
  lib/pricing.ts             precio_par, subtotal, descuento, total
  lib/schedule.ts            ciclo T-1/T/T+1 y cupos
  lib/store.ts               estado, pedidos, clientes y fidelidad
  lib/repository.ts          persistencia (localStorage → Firebase/Supabase)
  lib/pdf.ts · whatsapp.ts   comprobante PDF y resumen
public/
  manifest.webmanifest · sw.js · logo-valdiclean.png · icons/
capacitor.config.ts          appId cl.valdiclean.sneakers, webDir dist
```

## Migración 002: gastos y foto privada del dueño

Ejecuta **una vez** `supabase/002_gastos_y_motivacion.sql` en Supabase → SQL Editor (se puede repetir sin daño).
Crea `vc_expenses` (gastos del mes), `vc_owner_motivation` y el bucket **privado** `owner-motivation`,
todo con RLS sólo para el dueño (`vc_is_owner()`), sin tocar `vc_owners`, `vc_orders` ni `vc_customers`.
Mientras no la ejecutes, la app sigue funcionando: los gastos quedan guardados sólo en ese dispositivo y la foto de motivación no aparece.

## Migración 003: encuesta de satisfacción

Ejecuta **una vez** `supabase/003_calificaciones.sql` en Supabase → SQL Editor (se puede repetir sin daño).
Crea `vc_order_ratings` (1 calificación por orden, 1–5 estrellas + comentario de hasta 400 caracteres) y las funciones
`vc_submit_order_rating` / `vc_get_order_rating`. El cliente califica desde "Sigue tu pedido" cuando su orden está
**Entregada**, confirmando con los últimos 4 dígitos de su WhatsApp o su @instagram; sólo el dueño puede leer las calificaciones.

## Migración 004: reseñas públicas

Ejecuta **una vez** `supabase/004_resenas_publicas.sql` en Supabase → SQL Editor, **después de la 003**.
Agrega `is_public` a `vc_order_ratings` (el dueño puede ocultar reseñas desde el panel) y la función pública
`vc_public_ratings(n)`, que entrega sólo estrellas, comentario, fecha y nombre abreviado ("Nicole G."):
nunca teléfono, Instagram ni N° de orden. Los cambios se avisan en tiempo real por Broadcast (`vc-ratings`).
Mientras no la ejecutes, el bloque "Clientes felices" simplemente no aparece.

## Notificaciones push de reservas nuevas (migración 005 + Edge Function)

Al entrar una reserva en `vc_orders`, la base llama a la Edge Function `notify-new-order`, que envía
una notificación Web Push a los teléfonos del dueño ("🧼 Nueva reserva VC-…", pares y punto/horario de recepción).
Al tocarla se abre el panel. Sin WhatsApp automático. La vista pública nunca pide permiso de notificaciones.

1. **Edge Function** — Supabase → Edge Functions → *Deploy a new function* → *Via Editor*, nombre
   `notify-new-order`, pega `supabase/functions/notify-new-order/index.ts` y despliega.
   En los detalles de la función **desactiva "Verify JWT"** (el trigger de la base no envía JWT; la función
   sólo avisa por órdenes reales creadas hace < 15 min, una vez por orden).
2. **Secretos** — Edge Functions → Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`
   (`https://valdiclean-sneakers.vercel.app`). Claves nuevas: `npx web-push generate-vapid-keys`.
   La clave privada no se sube a GitHub.
3. **SQL** — ejecuta `supabase/005_notificaciones_push.sql` en el SQL Editor (si usas otro proyecto,
   cambia la URL de la función dentro del archivo).
4. **Teléfono del dueño** — Panel del dueño → "Activar notificaciones en este teléfono" → *Probar*.
   En iPhone primero hay que agregar la app a la pantalla de inicio (iOS 16.4 o superior).

Sin permiso o sin soporte, el panel igual avisa en tiempo real: bandeja "Reservas nuevas", sonido,
vibración y contador en el título / ícono de la app.

## Migración 006 (opcional recomendada): abonos y hora acordada

La hora acordada (HH:MM) y el abono de cada pedido se guardan dentro de `vc_orders.data`, así que se
sincronizan con Supabase sin cambiar tablas. Ejecuta `supabase/006_abonos_hora.sql` para que
"Sigue tu pedido" muestre el saldo correcto también en pedidos antiguos marcados "Pagado", y para que
una reserva pública no pueda traer un abono u hora inventados.

## Video de inicio (splash)

Video en `public/splash-valdiclean.mp4` (H.264 720×1280, 30 fps, sin audio, ≈0,4 MB). Se muestra una vez por sesión
(`sessionStorage: vc_splash_seen`), se omite con "reducir movimiento", tiene botón "Saltar" y, si el video
no existe, falla o el navegador lo bloquea, la app entra igual (tope de seguridad de ~3,5 s tras empezar).
Mientras carga se ve `public/splash-poster.jpg` (primer cuadro del video) como imagen fija.

## Fotos de referencia por material

El bloque "Zapatillas y Precios" muestra una foto por material desde `public/materials/`:
`cuero.jpg` (Cuero / Sintético), `malla.jpg` (Malla / Tela) y `gamuza.jpg` (Gamuza / Nobuck).
Formato recomendado: JPG horizontal 16:9 (ej. 1200×675, < 200 KB). Si falta una, se muestra un ícono limpio.
