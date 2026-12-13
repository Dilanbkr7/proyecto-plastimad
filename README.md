# PLASTIMAD

Tienda de macetas de madera plástica reciclada con vista 3D.

- **frontend/**: React + TypeScript + Vite.
- **backend/**: Node.js + Express + TypeScript, arquitectura MVC por capas.
- **database/schema.sql**: modelo relacional en MySQL.
- **postman/**: colección para probar la API.

## Requisitos

- Node.js 20.6 o superior
- MySQL 8.0.16 o superior

## Puesta en marcha

### 1. Base de datos y backend

```bash
cd backend
npm install
cp .env.example .env      # en Windows: copy .env.example .env
```

Edita `backend/.env` con el usuario y la contraseña de tu MySQL, y define
`ADMIN_EMAIL`, `ADMIN_NAME` y `ADMIN_PASSWORD` (mínimo 12 caracteres).

```bash
npm run db:setup       # crea la base "plastimad" y sus tablas
npm run admin:create   # crea la cuenta de administrador
npm run db:seed        # carga las 6 macetas base
npm run db:colors      # deja en cada producto solo Negro carbón, Tomate y Celeste
npm run dev            # API en http://localhost:4000/api
```

### 2. Frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

En desarrollo, Vite envía las llamadas a `/api` al backend (puerto 4000).

## Estructura del backend (MVC)

| Carpeta | Capa | Qué hace |
| --- | --- | --- |
| `src/models/` | Modelo | Consultas SQL a MySQL, una por tabla |
| `src/services/` | Modelo (reglas) | Reglas del negocio: registro, sesiones, roles |
| `src/controllers/` | Controlador | Recibe la petición, valida y responde JSON |
| `src/routes/` | Rutas | Asocia cada URL con su controlador |
| `src/middlewares/` | | Sesión, roles, origen permitido y errores |
| `src/utils/` | | Contraseñas (scrypt), cookies y validaciones |

La vista es el frontend en React, que consume la API en JSON.

## Módulo de cuentas

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/auth/session` | Todos | Usuario de la sesión actual o `null` |
| POST | `/api/auth/register` | Todos | Crea un cliente e inicia su sesión |
| POST | `/api/auth/login` | Todos | Inicia sesión |
| POST | `/api/auth/logout` | Todos | Cierra la sesión |
| POST | `/api/auth/forgot` | Todos | Envía el enlace para restablecer la contraseña |
| POST | `/api/auth/reset` | Todos | Nueva contraseña con el enlace (un solo uso, 30 minutos) |
| POST | `/api/auth/profile` | Con sesión | Cambia nombre, teléfono y empresa |
| POST | `/api/auth/password` | Con sesión | Cambia la contraseña y cierra las sesiones |
| GET | `/api/users` | Administrador | Lista cuentas con registro y último acceso |
| PATCH | `/api/users/:id` | Administrador | Cambia el nombre o activa/desactiva una cuenta |

Reglas:

- Las contraseñas tienen al menos 12 caracteres y se guardan con scrypt y sal.
- La sesión es una cookie `httpOnly` de 7 días; en la base solo se guarda el hash del token.
- El registro público siempre crea clientes. El administrador se crea con `npm run admin:create`.
- La cuenta del administrador no se puede desactivar. Una cuenta desactivada no puede ingresar.
- Hay límite de intentos: 10 inicios de sesión fallidos por correo cada 15 minutos.
- La tabla `audit` registra `user.created`, `auth.login`, `user.activate` y `user.deactivate`.

Páginas: `/acceso`, `/registro`, `/recuperar`, `/restablecer`, `/panel` (cliente) y `/admin` (administrador).

### Recuperar contraseña

Configura `SMTP_*` en `backend/.env` para enviar el correo de verdad (con Gmail
usa una contraseña de aplicación). En desarrollo, si lo dejas vacío, el correo
no se envía: se guarda como archivo en `backend/.data/mail/` y la consola del
backend muestra su ruta; abre el archivo y copia el enlace en el navegador.

## Módulo de productos

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/products` | Todos | Catálogo de la tienda (activos) |
| GET | `/api/products?all=true` | Administrador | Catálogo completo |
| POST | `/api/products` | Administrador | Crea un producto |
| PATCH | `/api/products/:id` | Administrador | Edita un producto |
| DELETE | `/api/products/:id` | Administrador | Elimina un producto (no las 6 base) |
| GET | `/api/products/:id/image` o `/model` | Todos | Foto o modelo 3D subido |
| PUT | `/api/products/:id/image` o `/model` | Administrador | Sube la foto o el modelo (bytes del archivo) |

Reglas (en `product-rules.ts`, igual en frontend y backend):

- Nombre de 3 a 60 caracteres, único sin importar tildes, mayúsculas ni espacios (409 si se repite).
- Descripción de 20 a 800 caracteres. Categoría de 2 a 40.
- Precio por unidad mayor que 0 y hasta $300, guardado en centavos. Incluye IVA y transporte.
- Tamaños: Pequeña (hasta 50 cm de ancho), Mediana (51 a 70) y Grande (más de 70).
- Foto JPG, PNG o WebP; modelo `.glb` en Negro carbón, comprimido en el navegador antes de subir (máximo 5 MB comprimido). Ambos se guardan en la tabla `product_media`.
- Los colores (Negro carbón, Tomate, Verde naturaleza, Celeste) solo se eligen cuando hay modelo 3D y solo tiñen el modelo; la foto no se pinta.
- Al eliminar, los pedidos guardan una copia del producto en `product_snapshot`. Las 6 macetas base no se pueden eliminar.

Para probarlo a mano: entra como administrador a `/admin`, pestaña «Productos», y usa «+ Nuevo producto».

## Módulo de tienda pública y 3D

| Ruta del navegador | Qué muestra |
| --- | --- |
| `/` | Portada: hero con scroll, colección, nuestra historia, asesoría y preguntas frecuentes |
| `/catalogo` | Catálogo completo con «Ver maceta y comprar» y «Ver en 3D» |
| `/experiencia` | Recorrido del basurero de plástico reciclado |

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/storefront` | Todos | Producto destacado de la portada (o la Semiesférica de respaldo) |

Cómo está hecha la animación (sin GSAP ni Lenis, solo el stack de la tesis):

- La escena del hero es un `Canvas` de React Three Fiber; `useFrame` mueve cámara, opacidad, altura y giro de las tres macetas según el avance del scroll. Las fotos se cargan con `useTexture` de Drei.
- El avance se lee del scroll nativo de la página (`getBoundingClientRect`) y se suaviza en cada cuadro con `requestAnimationFrame` (`src/services/motion.ts`). Un giro de rueda o un deslizamiento avanza una escena completa y, al soltar, se acomoda en la escena más cercana.
- La historia y la página `/experiencia` usan la misma utilidad: cada elemento cambia de posición, tamaño u opacidad según el tramo del scroll.
- La ficha de la maceta abre el visor 3D (girar y acercar) y el color elegido solo tiñe el modelo.
- «Agregar al carrito» guarda la maceta en el navegador (localStorage).

Para probarlo a mano: abre `http://localhost:5173/`, baja con la rueda por el hero (cambia Cónica → Semiesférica → Facetada), abre una maceta de la colección, prueba «Ver en 3D», cambia el color y agrega al carrito (el contador del encabezado sube).

## Módulo de carrito y compra contraentrega

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| POST | `/api/checkout` | Cliente | Registra un pedido contraentrega: una maceta («Comprar ahora») o todo el carrito (`items`) |

Reglas (en `checkout-rules.ts`, igual en frontend y backend):

- Datos de entrega: nombre 3 a 100, teléfono 7 a 30 con al menos 7 dígitos, ciudad 2 a 100, dirección 10 a 350, referencia 5 a 350.
- Cantidad de 1 a 99 por línea y como máximo 30 líneas.
- El servidor vuelve a calcular el total con los precios de la base; si no coincide con el que vio el cliente responde 409 «Recarga la página».
- La clave `checkout_key` evita pedidos duplicados: un reintento devuelve el mismo pedido.
- Solo compran cuentas de cliente; el administrador ve un aviso para entrar como cliente.
- Cada pedido deja un mensaje automático con el resumen (tabla `request_events`), que se verá en el módulo de pedidos.

Para probarlo a mano: con una cuenta de cliente, abre una maceta y usa «Comprar ahora», o agrega varias al carrito y entra a `/carrito` → «Finalizar compra». Sin sesión, el formulario te lleva a crear cuenta y vuelve a la compra.

## Módulo de pedidos y mensajes

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/requests` | Sesión | Pedidos: todos (administrador) o los propios (cliente), los más recientes primero |
| GET | `/api/requests/:id` | Sesión | Pedido con su conversación (las notas internas solo las ve el administrador) |
| PATCH | `/api/requests/:id` | Sesión | Mensaje (`message`), cambio de estado (`status`) o calificación (`rating`) |

Reglas (en `request-rules.ts`, igual en frontend y backend):

- Seguimiento: Recibido → Confirmado → Enviado → Entregado, o Cancelado. Un pedido entregado se puede reabrir (vuelve a Enviado).
- El administrador avanza el estado; el cliente solo puede cancelar antes del envío. Otro cambio responde 409 «Ese cambio de estado no está permitido.».
- Mensajes de hasta 3000 caracteres. La conversación sigue abierta después de Entregado y se cierra al cancelar.
- Calificación de 1 a 5 estrellas: solo el cliente, cuando el pedido está Entregado y una sola vez. Queda un mensaje automático en la conversación.
- Los pedidos solo se crean al comprar (`POST /api/checkout`); no hay creación manual desde el panel.

Para probarlo a mano: compra con una cuenta de cliente y abre «Mis pedidos» (`/panel`). En otra ventana
(o en modo incógnito) entra como administrador a `/admin`, abre el pedido, escribe un mensaje y usa
«Confirmar pedido», «Marcar como enviado» y «Marcar como entregado». El cliente ve los cambios en
unos segundos y, al llegar a Entregado, se abre la ventana de 5 estrellas.

## Módulo de quejas y sugerencias

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/feedback` | Sesión | Quejas y sugerencias: todas (administrador) o las propias (cliente) |
| POST | `/api/feedback` | Sesión | Registra una queja o sugerencia (máximo 20 por hora) |
| PATCH | `/api/feedback/:id` | Administrador | Responde y cambia el estado: Abierta, En revisión o Resuelta |

Reglas (en `product-rules.ts`, igual en frontend y backend):

- Tipo: queja o sugerencia. Asunto de 3 a 20 caracteres y mensaje de 10 a 30.
- La respuesta del equipo tiene de 3 a 3000 caracteres.
- Un mensaje resuelto queda cerrado: otro cambio responde 409 «Este mensaje ya está resuelto y no se puede modificar.».

Para probarlo a mano: con una cuenta de cliente, usa «Te escuchamos» en la portada o la pestaña
«Quejas y sugerencias» del panel. Como administrador, abre esa pestaña en `/admin`, usa
«Responder y gestionar», escribe la respuesta y elige el estado. El cliente ve la respuesta en su panel.

## Módulo de base de datos (consulta)

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/database?table=products` | Administrador | Lista las 12 tablas con su cantidad de registros y columnas, y hasta 50 registros de la tabla elegida |

- Es de solo lectura: cualquier otro método responde 405 «Consulta de solo lectura.».
- Solo se pueden consultar tablas de una lista fija; otra responde 400 «Tabla no disponible.».
- Las tablas con datos privados (sesiones, tokens, imágenes, conversaciones con IA) muestran solo su estructura, y nunca se muestran las contraseñas.

Para probarlo a mano: entra como administrador a `/admin` → «Base de datos» y cambia de tabla en la lista.

## Módulo de inteligencia artificial (Hugging Face)

| Método | Ruta | Quién | Qué hace |
| --- | --- | --- | --- |
| GET | `/api/personalization` | Público | Indica si la personalización está activa, con las macetas y colores |
| POST | `/api/personalization` | Público | Recibe la foto del espacio (formulario) y empieza una propuesta con una maceta |
| GET | `/api/personalization/:id` | Quien la creó | Estado de la propuesta (pendiente o lista) |
| GET | `/api/personalization/:id/image` | Quien la creó | Imagen de la propuesta (24 horas) |
| POST | `/api/assistant` | Público | Asistente de la tienda: responde con los datos publicados del catálogo |
| GET | `/api/analyses/:id/image` | Dueño o administrador | Imagen de la propuesta guardada con un pedido |

- «Personaliza tu espacio»: el cliente sube una foto, elige negro carbón, tomate o celeste (o modelo y color al
  azar) y el editor Qwen de Hugging Face coloca una sola maceta del catálogo en su foto. «Probar otra maceta»
  recorre las demás sin repetir hasta «Volver a explorar».
- El cliente solo ve textos sencillos; los detalles técnicos de Hugging Face (cuota, token) salen en la
  consola del backend.
- «Comprar esta maceta» abre la compra contraentrega; la imagen de la propuesta queda guardada con el pedido
  y se ve en «Mis pedidos» y en la bandeja del administrador.
- La foto se prepara en el navegador (orientación correcta, máximo 960 px, WebP) antes de enviarla.
- Límites: 6 propuestas por hora por persona, 18 por hora en total y una en curso a la vez.
- El asistente no usa servicios externos. Consulta todas las macetas activas de la base de datos (una maceta
  nueva entra sola). Si la pregunta nombra una maceta («la cónica») responde sobre ella; si no, sobre todas.
  Reconoce el tema por palabras relacionadas («precio», «cuestan», «valor», «tamaño», «altura», «material»…);
  la lista está en `backend/src/utils/assistant.ts` (`topicKeywords`) y se puede ampliar.
- Colores de todo el sistema: Negro carbón, Tomate y Celeste (`PLANTER_COLORS` en product-rules). El servidor
  rechaza otros colores.

Configuración en `backend/.env`: `HF_TOKEN` (token de Hugging Face). Para probar sin gastar la cuota usa
`HF_SIMULATE=true`: la propuesta se marca como «Modo de prueba», muestra tu misma foto y elige una maceta del catálogo.
Las pruebas automáticas nunca llaman a Hugging Face (usan respuestas simuladas).

Para probarlo a mano: con `HF_SIMULATE=true`, abre `/#analiza`, sube una foto, elige un color, marca la
autorización y pulsa «Personalizar mi espacio». Luego «Comprar esta maceta» y revisa el pedido en `/panel`.

## Publicación (Netlify + Render + Railway)

El frontend se publica en **Netlify**, el backend en **Render** y MySQL en **Railway**, los tres en plan
gratis. Netlify reenvía `/api/*` al backend (`netlify.toml`), así el navegador ve un solo sitio y la sesión
funciona igual que en tu PC.

1. **MySQL en Railway:** New Project → Database → MySQL. En la pestaña *Connect* copia los datos de conexión
   pública (host, puerto, usuario, contraseña y base). En tu PC crea `backend/.env.railway` con esos valores
   (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`) y ejecuta en `backend`:
   ```
   npx tsx --env-file=.env.railway scripts/setup-db.ts
   npx tsx --env-file=.env.railway scripts/seed-products.ts
   npx tsx --env-file=.env.railway scripts/create-admin.ts
   ```
2. **Backend en Render:** New → Blueprint → elige el repositorio (usa `render.yaml`). Completa las variables
   que pide: `APP_URL` (la dirección de Netlify, p. ej. `https://plastimad.netlify.app`), los `DB_*` de Railway,
   `HF_TOKEN` y los datos de correo. El servicio debe llamarse `plastimad-api`; si Render le da otra dirección,
   cámbiala en `netlify.toml`.
3. **Frontend en Netlify:** Add new site → Import from Git → elige el repositorio. Netlify lee `netlify.toml`
   (carpeta `frontend`, comando `npm run build`, carpeta `dist`).
4. **Correo (Nodemailer + Brevo):** Render gratis bloquea los puertos 587 y 465, por eso se usa Brevo por el
   puerto 2525. En Brevo → SMTP & API copia el usuario y la clave SMTP; en Render pon `SMTP_USER`,
   `SMTP_PASSWORD` y en `SMTP_FROM` el correo que verificaste en Brevo.

En el plan gratis, Render y Railway se apagan tras unos minutos sin visitas: la primera carga después de
una pausa puede tardar cerca de un minuto.

## Pruebas

```bash
cd backend && npm test
cd frontend && npm test
```

### Postman

Importa las colecciones de `postman/` (cuentas, productos, tienda, carrito, pedidos, quejas, base de datos e IA). Postman guarda la
cookie de sesión automáticamente entre peticiones.

Las peticiones POST y PATCH deben llevar el encabezado
`Origin: http://localhost:5173` (ya viene en la colección); sin él, la API
responde 403 como protección contra solicitudes de otros sitios.
