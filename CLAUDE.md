# Tkicks — conocimiento de diseño

Resumen de las skills de diseño instaladas en `.claude/skills/` (apple-design,
emil-design-eng, impeccable, taste, mobile-native). Están con
`disable-model-invocation: true` para no gastar contexto: **para cambios de
diseño alcanza con esto**. Leer una skill completa solo si el dueño la pide por
nombre (`/apple-design`, etc.) o si hace falta un detalle que acá no está.

## Reglas del dueño (no negociables)
- Lenguaje visual de apple.com, según **`DESIGN.md`** (la referencia que mandó el dueño, oct 2026: copiarla lo más parecido posible). Fuente: solo la de Apple (SF Pro / system-ui). Nada de fuentes nuevas.
- Tokens de DESIGN.md ya aplicados: tinta `#1d1d1f`; franjas `#ffffff` / `#f5f5f7`; links `#0066cc` (`text-primary`); botones llenos `#0071e3` (`btn-apple`, `bg-pricing`); "Nuevo" `#b64400` en texto solo; hilos `#d6d6d6`; tarjetas y fotos 28px (`rounded-2xl`/`3xl`); hero 80px/600; titular de sección 40px/600 (`t-section`); 90px entre secciones (`tile`); sin sombras ni degradés.
- Tipografía uniforme y con peso; no mezclar pesos finos. Textos en español rioplatense (vos: "Seleccioná", "Mirá").
- Celular primero: 93% del tráfico. Carruseles compactos de a dos en celular. Probar también en 360px de ancho (la mayoría de los Android): una grilla sin `grid-cols-1` se ensancha con su contenido y la página se corta del lado derecho (pasó en la ficha, nov 2026).
- Panel `/admin`: scrollea la página, nunca una caja interna (`components/admin/AdminShell.tsx`). El armado anterior (`h-screen` + `overflow-y-auto` dentro del contenedor de la tienda) daba dos scrolls y perdía la posición al volver atrás. `SiteMain` le saca el margen de la tienda y `RouteTransitions` no lo reinicia al cambiar de sección.
- Hero de la home: solo la marca y las dos píldoras, sin fotos de productos (80px en escritorio, compacto en celular); debajo "Elegí tu estilo" con las categorías en fotos grandes (`CategoryShowcase`; en celular, grilla pareja de 2×2 con las cuatro enteras en la primera pantalla. Se probó una fila que se deslizaba de costado, nov 2026, y el dueño la rechazó por tosca: el cliente nunca tiene que deslizar para ver las categorías). Cada categoría tiene su encuadre en el celular (`focus` en `CATEGORY_TILES`: pantalones de la cintura para abajo) y después la grilla de recién llegados. Opiniones al final. Se probaron círculos y cuadraditos tipo historias de Instagram (oct 2026) y al dueño le parecieron menos profesionales: no volver a eso.
- Precios: el USD es el precio principal (como lo carga el dueño) y los pesos van debajo, con las tarjetas de transferencia y cuotas en la ficha. Se probó poner los pesos primero (oct 2026) y el dueño pidió volver al USD.
- No mostrar ventas ni compradores recientes (el aviso "se vendió hace X" se sacó en nov 2026 a pedido del dueño: no quiere que se vea quién compró ni cuánto). La confianza va con garantías reales, opiniones y preguntas frecuentes: `lib/trust.ts`, `TrustSection`, `Faq`.
- Contador de visitas en la ficha ("18 personas lo vieron en los últimos 7 días", nov 2026): sale de las visitas reales (`lib/productViews.ts`, tabla `analytics_visits`) y no aparece si el número es chico. En las tarjetas va como píldora sobre la foto, arriba a la izquierda ("18 vistas", `ProductViewsProvider` + `/api/product-views`): llega después de cargar y ahí no mueve la grilla. Nunca inflarlo, redondearlo ni simular "viendo ahora".
- Titulares directos, de un solo tono, sin punto final ("Recién llegados"). El titular en dos tonos con frase gris se usaba en todas las secciones y sonaba a plantilla.
- "Subí a GitHub" = commit a `main` + push = producción (Vercel). Compilar con `npm run build` antes.

## Piezas que ya existen (usarlas, no inventar otras)
- Tipografía: `t-hero t-display t-section t-lead t-tagline t-body t-strong t-caption t-fine`; titular en dos tonos con `<span className="t-muted">`.
- Franjas: `bleed` + `tile-light | tile-parchment | tile-dark | tile-black`, `tile-inner`. El cambio de color es el divisor (sin bordes ni sombras).
- Botones: `btn-apple`, `btn-apple-ghost`, `link-apple` (con ›), `paddle-apple` (círculo sobre fotos), `pill-apple` (filtros: píldora con hilo gris, elegida en tinta vía `aria-current`/`aria-pressed`). Tarjeta de producto: `store-card` + `store-media` (sobre blanco, sin tarjeta y foto en marco gris; dentro de `tile-parchment`, tarjeta blanca).
- Aparición al scrollear: `data-reveal` (sube) y `data-reveal="clip"` (fotos, recorte). Solo en contenido, **nunca en encabezados**.
- Hero: `hero-line` (máscara) y `hero-rise hero-d1..d4`. Un solo momento animado por pantalla.
- Curvas: `var(--ease-out)` entradas/UI, `var(--ease-in-out)` movimiento en pantalla, `var(--ease-drawer)` paneles; `ease-apple` en Tailwind.
- Material: `material-nav` (vidrio claro de la barra, como apple.com; menús desplegables en `#fafafc`). Gesto: `lib/useSwipeToDismiss.ts` (paneles que se cierran con el dedo). `lib/haptics.ts` (vibración en momentos clave).
- `TouchFeedback` hace funcionar `:active` en iPhone; no sacarlo.
- Cupones: las reglas viven en un solo lugar, `lib/coupons.ts` (`evaluateCoupon`, `couponSummary`); lo usan la vista previa del checkout, el alta del pedido (`lib/orders/coupon.ts`) y el panel. Una condición nueva se agrega ahí, con su test, no en cada pantalla. Las fechas van en hora argentina (`dayStartAR`/`dayEndAR`).
- Popup de cupón por WhatsApp: `components/promo/CouponPopup.tsx` (sale en cada entrada a la web hasta que dejan sus datos —el dueño no quiso que se esconda al cerrarlo—, nunca encima de otro popup), `app/api/subscribers` y `lib/whatsapp.ts`. El código del cupón no va a `settings` ni al navegador hasta que dejan el número (`discount_codes.popup`). El envío automático usa la API oficial de Meta con una plantilla aprobada y las variables `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_COUPON_TEMPLATE`; sin ellas el cupón se muestra en pantalla. Tiene dos modos (`settings.coupon_popup.mode`): `coupon` entrega el cupón al instante; `list` pide email y WhatsApp y el dueño manda los cupones a mano desde /admin/cupones (Black Friday 2026). Diseño (nov 2026, el dueño rechazó la primera versión blanca por genérica): hoja negra (`<Sheet tone="dark">`), los descuentos en grande como mosaicos (`promo-tile`), campos `promo-field` y botón blanco `promo-cta`; aparece a los 4 s.
- Cuenta para transferencias (dic 2026): alias, titular, alias en dólares y billetera se cambian en /admin/ajustes (`settings.payment_account`, `lib/paymentAccount.ts`); nunca escribirlos en el código. El servidor la lee al crear el pedido y se la manda al cliente, sin caché; si no la puede leer no se muestra la de respaldo, se ofrece pedirla por WhatsApp.
- Costo y margen (nov 2026): el costo es obligatorio al cargar o editar un producto y va en la tabla privada `product_costs` (supabase/migration-costos.sql), nunca en `products`, que la tienda lee pública. Cálculos en `lib/pricing.ts`, panel `components/admin/ProfitPanel.tsx`. Competencia: el dueño carga las webs de otros revendedores en /admin/competencia (tabla privada `competitor_sites`); las tiendas Shopify (`/search/suggest.json`) y WooCommerce (Store API) se leen desde el servidor (`lib/competitorFetch.ts`, 10 min de caché, sin hacerse pasar por navegador) y el resto queda como link. Solo se compara contra el mismo producto: lo decide Claude (`lib/competitorAI.ts`, `claude-opus-5-5`, salida estructurada, 30 min de caché, se activa con `ANTHROPIC_API_KEY`) y, sin clave o si falla, las reglas de `sameProduct` (descarta otra caña, talles de niño o mujer, otro número de modelo y, en títulos cortos, otra colorway). La IA no calcula porcentajes: los números del resumen salen del panel.
- Apertura de la ficha (dic 2026): al tocar una tarjeta la ficha se ve al instante con lo que la tarjeta ya tiene (foto, nombre, precio) y el resto en gris, mientras el servidor arma la real: `lib/productPreview.ts`, `components/ProductPreview.tsx`, `store/productNav.ts`. Con View Transitions (Chrome, Safari 18+) la foto viaja desde la tarjeta; sin ellas, fundido. La vista previa repite la estructura de arriba de `ProductView` (miga, columnas, marco 4:5, puntos, título, precio): si se cambia una, se cambia la otra, y se comprueba que foto y título caigan en el mismo píxel en 360, 390 y 1440. La ficha que llega desde la vista previa no vuelve a animar su entrada. No precargar fichas al tocar ni al aparecer: se generan en cada visita y cada precarga es una función de Vercel (el toque que empieza un scroll también dispara). No usar `next-view-transitions`: congela la pantalla mientras espera al servidor.
- Zoom de fotos en la ficha: PhotoSwipe en `components/pdp/ImageCarousel.tsx` (un toque o el botón de lupa; doble toque y dos dedos acercan; fondo blanco, `.pswp.pswp--tkicks`). La librería se baja al primer toque. Los niveles de zoom van relativos a `fit`, no en números sueltos (un 2.5 son 3500px).
- Vibración: en Android `haptic()` (`lib/haptics.ts`); en iPhone `<HapticLayer />` dentro del botón (`relative`), que usa la librería ios-haptics (un interruptor nativo invisible; Safari no tiene otra forma). El `onClick` de ese botón no puede llamar a `preventDefault()`.
- Números que ruedan (`components/ui/Money.tsx`, librería number-flow): solo importes que el cliente mueve con una acción (carrito, total del checkout). Un precio fijo va como texto.
- Fluidez real: `components/WebVitalsReporter.tsx` manda un evento `web_vitals` por carga de página (LCP, INP, CLS; librería web-vitals) y `lib/analytics/vitals.ts` lo resume en /admin/analytics con el percentil 75. Ese evento no es actividad de la persona: queda fuera del embudo y de "dónde se van".
- Scroll: siempre el nativo. No sumar librerías de scroll suave (Lenis y similares): en celular se sienten peor que el del sistema.
- Talles de zapatillas (dic 2026): la tabla de Nike es la global de la tienda (`lib/sneakerSizes.ts`, copiada de nike.com/size-fit; el talle argentino es el EU de Nike menos 1, como lo publican las tiendas Nike del país). El dueño carga el talle en US y la ficha muestra sola "ARG 41,5 · 27 cm" en cada botón y en la guía (`components/pdp/SneakerSizeGuide.tsx`); no se carga a mano en ningún lado ni se guarda en la base. "CM" es el de la etiqueta, no el largo del pie (Nike lo aclara). Un talle que no es US ("42") sale sin equivalencia: no adivinar.
- Recomendación de talle: "calza chico, pedí medio punto más" y una aclaración libre, por producto, en /admin/productos (`components/admin/FitAdviceEditor.tsx`). Va en `products.size_guide.fit`, junto a las medidas (`sizeGuideValue`, `parseSizeFit`, `fitText` en `lib/sizeGuide.ts`); en ropa se habla de talles enteros. El dueño venía escribiéndola en el nombre del talle ("9 FIT 8 8.5", "XL FIT L"): ahora va ahí.
- Popups: siempre `components/ui/Sheet.tsx` (hoja desde abajo en celular, tarjeta centrada en escritorio, fondo desenfocado, foco adentro, se cierra deslizando). Sin `onClose` es bloqueante. Avisos flotantes (pistas del sorteo): tarjeta blanca sólida de 18px con sombra suave. Nunca degradés, brillos ni emojis; nunca inventar datos (ej.: ciudad de una venta).

## Movimiento (Emil + Apple)
- ¿Se ve cien veces por día? No animar. Acciones de teclado: nunca.
- Respuesta al apoyar el dedo, no al soltar: `:active` → `scale(0.97)` en ~100ms. Nunca `scale(0)`: mínimo 0.95 + opacidad.
- Duraciones: presión 100–160ms, menús 150–250ms, paneles 200–500ms. UI por debajo de 300ms.
- Entradas con ease-out propio; nunca `ease-in`. Solo `transform`, `opacity` (y `clip-path`/`filter` puntual). Nada de `transition-all`: listar propiedades.
- Sin rebote salvo que el usuario haya lanzado algo con el dedo. Popups se "materializan": `blur(8px)+scale(.96)` → nítido.
- Entra y sale por el mismo camino (el carrito entra y sale por la derecha). Los menús nacen desde su botón (`transform-origin`).
- Gestos: seguir al dedo 1:1, resistencia en los bordes (rubber band), decidir por la inercia proyectada, salida desde la posición actual.
- Transiciones CSS (interrumpibles) antes que `@keyframes` para UI que se puede disparar varias veces.
- Hover solo con mouse (Tailwind `hoverOnlyWhenSupported` ya lo hace; en CSS propio usar `@media (hover: hover) and (pointer: fine)`).
- Movimiento reducido = menos, no cero: fundidos cortos en vez de desplazamientos.
- **Nunca mandar contenido invisible desde el servidor** (`initial={{opacity:0}}` de framer-motion, `opacity-0` hasta que cargue JS). Con datos móviles dejaba la página en blanco ~7 s y parecía colgada. Entradas: CSS que corre sin JS (`page-enter`, `hero-rise`) o `data-reveal` (mejora progresiva).

## Materiales y accesibilidad
- Barras y hojas flotantes: fondo translúcido + `backdrop-filter: saturate(180%) blur(20px)`; el contenido pasa por debajo. No apilar vidrio claro sobre vidrio claro.
- `prefers-reduced-transparency` → superficies sólidas; `prefers-contrast: more` → bordes definidos (ya hay bloque en `globals.css`).
- Objetivos táctiles ≥ 44px. Contraste AA. Foco visible. `alt` en toda imagen con contenido.

## Piso de calidad (Impeccable / Taste)
- Nada de etiqueta chica arriba del título, emojis como íconos, degradés decorativos, texto violeta/azul "IA", signos de exclamación en confirmaciones.
- Copy directo y concreto; sin "¡Oops!" ni frases de relleno. No inventar datos, reseñas ni promociones.
- Estados completos: cargando (esqueleto con la forma real), vacío (con salida útil), error (en línea, en el campo).
- Las promos se leen de la base (`useInstallmentsPromo`, `settings`), nunca fechas fijas en el código.

## Verificación (una ronda, no un bucle)
`npm run build` → `npx next start -p 3006` → capturas con Playwright en 390×844 y 1440×900 de `/`, `/ofertas`, una ficha, `/checkout`, una 404.
En los tests: interceptar `**/rest/v1/**` que no sea GET (responder 201), `/api/analytics/**` (204) y `/api/orders**` (500) para no ensuciar analíticas ni crear pedidos reales.
