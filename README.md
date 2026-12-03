# chit-go-front

Front de Chit&Go: una sola PWA con React, Vite, TypeScript y Tailwind, con una sección por rol.
El back está en [Chit-Go-Backend](https://github.com/AlanWeishein/Chit-Go-Backend).

## Stack

React 19, Vite 7, TypeScript 5.9, Tailwind 4, `react-router-dom` 7, `@stomp/stompjs` 7 y `qrcode.react` 4 (las
versiones exactas están en `package.json`). Hace falta Node 20.19+ o 22.12+, que es lo que pide Vite 7. La imagen de
Docker y el build de GitHub Actions usan Node 26.

## Cómo correrlo

1. Levantar el back (Compose con MySQL en el 3307, y el back con el perfil `dev`). Los pasos están en su
   [README](https://github.com/AlanWeishein/Chit-Go-Backend/blob/develop/README.md#c%C3%B3mo-correrlo).
   Para saber si está vivo: `GET http://localhost:8080/api/v1/ping`.
2. En esta carpeta: `npm install` y `npm run dev`.
3. Abrir `http://localhost:5173` (si el puerto está ocupado, Vite elige otro y lo dice en la consola).

Se entra siempre por la URL de Vite, nunca directo al 8080. En desarrollo Vite reenvía `/api` y `/ws` al
back (`vite.config.ts`), así el front y la API comparten origen y las cookies andan sin CORS.

## Imagen de Docker

El `Dockerfile` arma la imagen del front en dos etapas: compila con Node (`npm ci` y `npm run build`) y
sirve el `dist/` con nginx, con un usuario sin privilegios. `nginx.conf` hace lo mismo que el proxy de Vite:
reenvía `/api` y `/ws` al back, que tiene que llamarse `back` y escuchar en el 8080. Cualquier otra ruta
devuelve `index.html`. Además, deja subir hasta 5 MB (la foto del plato) y manda `index.html` con
`Cache-Control: no-cache`, para que el navegador no cargue el JS de un build viejo.

```
docker build -t chitgo-front .
docker run --rm -p 8088:80 --add-host=back:host-gateway chitgo-front
```

El segundo comando usa el back que corre en la compu (en el 8080, con `dev`), y el front queda en
`http://localhost:8088`. El compose completo (base, back y front) está en el repo de entrega.

## Variables de entorno

Hay una sola, y es opcional: `VITE_MOCKS`. Con `VITE_MOCKS=true` en un archivo `.env.local` (que git
ignora), `npm run dev` responde el login con datos de prueba. Los datos están en el comentario
de `src/compartido/api/auth.ts`. Cubre la lista de staff, el PIN, el login del Admin, la sesión y el cierre de
sesión. Todo lo demás va siempre al back real: la cookie de dispositivo, `/auth/mozo/login`, `/auth/credencial`
y todas las pantallas. Sin el archivo, o con la variable en `false`, va todo al back. Para probar contra el back,
que sea `false`. En el build de producción los mocks nunca se usan.

## Scripts

- `npm run dev`: servidor de desarrollo de Vite.
- `npm run build`: revisa los tipos (`tsc --noEmit`) y arma el build en `dist/`.
- `npm run preview`: sirve el build ya armado.
- `npm run typecheck`: solo revisa los tipos.

`npm run dev` no revisa los tipos: un error de TypeScript no frena el servidor, pero sí el build. Antes de
abrir un PR, correr `npm run build`.

Después de traer cambios (un `pull` o un merge) que tocan `package-lock.json`, correr `npm install`: si no,
falta en `node_modules` el paquete nuevo y el build no encuentra el import.

No hay tests automáticos. Cada cambio se prueba con `npm run build` y un recorrido en el navegador contra el
back real, al tamaño del dispositivo de cada rol (la tabla está en `DESIGN.md`: celular para el cliente y el
mozo, tablet para Caja, 1280 px para Cocina y el Admin).

## Estructura

### Las carpetas

```
src/
├── main.tsx          arranca React con el router y la sesión del personal (SesionProvider)
├── App.tsx           todas las rutas
├── roles/            una carpeta por rol
│   ├── cliente/      la carta, el carrito, "Mi cuenta" y "Me voy" (se entra por /mesa/{tokenQR})
│   ├── acceso/       el login del personal (PIN, usuario y contraseña del mozo, email del Admin) y el primer ingreso
│   ├── mozo/         sus mesas, el detalle de una mesa, los avisos y su turno
│   ├── caja/         la cola de aprobación, cuentas por cobrar y pedidos aprobados; también la tabla de
│   │                 disponibilidad, que hoy usa solo el Admin
│   ├── cocina/       el KDS con sus tres columnas y el panel de disponibilidad
│   ├── admin/        el panel del Admin y del Gerente/Dueño: dashboard, carta, mesas y QR, empleados, reportes,
│   │                 auditoría, administradores, disponibilidad, accesos y configuración
│   ├── salon/        la pantalla pública del salón (P-20), sin login: solo paginas/ y su hook
│   └── plataforma/   vacía: el SuperAdmin no tiene pantallas
├── compartido/
│   ├── api/          un archivo por rol o tema (auth, cliente, caja, cocina, mozo, admin, gerente…); http.ts es el
│   │                 único que llama a fetch, y errores.ts y paginacion.ts los usan todos
│   ├── sesion/       SesionContext, RutaProtegida, ConCredencialPropia, la ruta inicial de cada rol, el token de
│   │                 la mesa (localStorage) y el de staff (sessionStorage)
│   ├── ws/           conexion.ts (la única conexión STOMP) y useEnVivo (el hook del personal)
│   ├── tipos/        tipos del contrato que usan varios roles
│   ├── ui/           piezas de varios roles (paginación, filtros, diálogos, la barra de mesas sin mozo) e iconos/,
│   │                 con los SVG exportados del Mockup
│   ├── utils/        textoDeFallo.ts, que hoy no usa nadie
│   └── estilos/      index.css: los colores, las fuentes y las clases de los botones
└── mocks/            vacía: los mocks del login están en compartido/api/auth.ts
```

### Cómo se arma cada rol

Cada rol tiene `paginas/`, con una pantalla por ruta, y `componentes/`, con lo que usan solo sus pantallas. En la
raíz del rol van sus hooks (`useCarrito.ts`, `useColaDeAprobacion.ts`…) y funciones chicas (`tiempo.ts`,
`formato.ts`). Admin suma `secciones.ts`: de ahí salen el menú lateral y qué roles ven cada ruta, así no se pueden
separar.

Las reglas:

- Las pantallas nunca llaman a `fetch` directo: pasan por `compartido/api`.
- El WebSocket va por `compartido/ws`. Hay una sola conexión en la app: la abre el marco del rol (Caja, Mozo,
  Admin) o la pantalla (Cocina, el cliente, el salón), y se cierra al salir.
- `RutaProtegida` manda al login si no hay sesión y a la pantalla de su rol si entra a otra. Es solo comodidad: el
  permiso de verdad lo controla el back en cada endpoint.

### Las rutas

Están todas en `src/App.tsx`. Entre paréntesis, la pantalla del Mockup.

- `/mesa/{tokenQR}`: el cliente. Es la carta (P-01) y, en modo lectura, P-01b.
- `/mesa/{tokenQR}/pedido`: el carrito (P-02). Solo para el iniciador.
- `/mesa/{tokenQR}/cuenta`: "Mi cuenta" (P-03), con el seguimiento de los pedidos, cancelar uno que está en
  espera, pedir la cuenta (P-03b a P-03f) y "Me voy". Solo para el iniciador.

  En modo lectura (un celular que no abrió la cuenta), `/pedido` y `/cuenta` vuelven a la carta.
- `/staff/{tokenStaff}`: el login con PIN de Mozo, Caja y Cocina (P-04), y el de usuario y contraseña del mozo
  (P-32). `/staff/{tokenStaff}/elegir-pin` es el primer ingreso (P-30, P-31 y P-32b).
- `/staff/{tokenStaff}/caja`: la entrada de la tablet de Caja (P-22). Siempre muestra la lista de nombres, sin mirar
  la cookie de dispositivo. `?cerrada=inactividad` muestra el aviso de caja cerrada (P-22c), que hoy nada dispara.
- `/admin/login`: el login con email del Admin y del Gerente/Dueño (P-12). `/admin/cambiar-contrasena` es su primer
  ingreso (P-29).
- `/pantalla/{tokenPantalla}`: la pantalla del salón (P-20), pública y sin login. Muestra los pedidos en
  preparación y listos. El Admin saca la dirección de Configuración.
- `/mozo/mesas` (P-05), `/mozo/mesas/{mesaId}` (P-06), `/mozo/avisos` (P-07) y `/mozo/turno` (P-33). `/mozo` va a
  las mesas.
- `/caja/pedidos`: la cola de aprobación (P-08), con la alerta de los 3 minutos. `/caja/cuentas` es Cuentas por
  cobrar (P-09) y `/caja/aprobados`, los pedidos aprobados (P-36), para priorizar y cancelar. `/caja` va a la cola.
- `/cocina`: la cola de cocina, el KDS (P-11), con el panel de disponibilidad.
- `/admin`: el marco con el menú lateral. El Admin entra al Dashboard y el Gerente/Dueño, a Administradores.
  - Solo el Admin: `/admin/dashboard` (P-13), `/admin/menu` (P-14, con el alta y la edición en un diálogo),
    `/admin/menu/categorias` (P-14c), `/admin/mesas` (P-15, con el QR impreso, P-38), `/admin/empleados` (P-16),
    `/admin/disponibilidad` (P-10c) y `/admin/configuracion` (P-34: el tiempo de inactividad y la dirección de la
    pantalla del salón).
  - Los dos: `/admin/reportes` (P-17), `/admin/auditoria` (P-18) y `/admin/accesos` (el QR y el link de staff y el
    link de caja; no está en el Mockup). Cada uno le pide a su ruta del back.
  - Solo el Gerente/Dueño: `/admin/administradores` (P-19).
- `/plataforma`: "En construcción".

### De punta a punta: la cola de Cocina

La pantalla de Cocina (P-11) pide la cola al back, se actualiza sola por WebSocket y manda acciones con CSRF:

1. `App.tsx`: `/cocina/*` pasa por `RutaProtegida` (solo `COCINA`) y `ConCredencialPropia` (si el PIN es
   provisorio, primero lo cambia) y llega a `roles/cocina/paginas/ColaCocina.tsx`.
2. `recargar()` llama a `obtenerCola()` de `compartido/api/cocina.ts`, que llama a `api()` de
   `compartido/api/http.ts`. Ese hace `GET /api/v1/cocina/pedidos` con la cookie de sesión. Vite en desarrollo, o
   nginx en Docker, lo reenvía al back, y lo atiende `CocinaController`.
3. `useEnVivo(localId, ['cocina/cola'], recargar)` (`compartido/ws/useEnVivo.ts`) abre la conexión de
   `compartido/ws/conexion.ts` y se suscribe a `/topic/local/{localId}/cocina/cola`. Ahí el back publica cuando
   Caja aprueba, prioriza o cancela un pedido. Con cada evento, al conectar y al reconectar, la pantalla vuelve a
   pedir el GET: nunca se arma con lo que trae el evento.
4. "Empezar" llama a `empezarPedido(id)`, que hace `POST /api/v1/cocina/pedidos/{id}/en-preparacion`. `http.ts` le
   suma el header `X-XSRF-TOKEN`. Si sale bien, recarga. Si da 409 (otro lo movió) o 404 (Caja lo canceló), muestra
   el aviso y recarga.

## Cómo se habla con el back

El contrato completo (rutas, cuerpos y errores) está en Swagger, que el back sirve con los perfiles `dev` y
`demo`: con el back en la compu, `http://localhost:8080/api/swagger-ui.html`. Acá va solo lo que el front tiene que
respetar.

**Personal** (Mozo, Caja, Cocina, Admin y Gerente/Dueño):

- La sesión es una cookie `HttpOnly` (`chitgo_sesion`). El front no la puede leer: para saber quién está
  logueado llama a `GET /api/v1/auth/sesion`, que da `401` si no hay sesión.
- Todo `POST`, `PUT`, `PATCH` y `DELETE` lleva el header `X-XSRF-TOKEN`, con el valor de la cookie
  `XSRF-TOKEN`. `http.ts` la lee al mandar cada request, porque la cookie cambia en cada respuesta con
  sesión. Sin el header, el back responde `403`.
- Los errores llegan como ProblemDetail. Para decidir qué hacer se compara el `codigo` (por ejemplo
  `CONTRASENA_REQUERIDA`) y el status, no el texto del `detail`.
- El WebSocket se autentica con la cookie de sesión, que viaja en el handshake de `/ws`. Las pantallas se suscriben
  a `/topic/local/{localId}/...`: `caja/pedidos`, `alertas` (mesas sin mozo), `cocina/cola` y `mozo/avisos`.
  `useEnVivo` admite una sola pantalla por vez: en Caja, la conexión es del marco y la comparten sus pantallas.

**Cliente** (anónimo, sin login):

- La mesa se identifica con el `tokenQR` de la URL. El número de mesa nunca viaja.
- El celular se identifica con el header `X-Session-Token`. El `tokenSesion` se guarda en `localStorage`,
  con la clave `chitgo-mesa:{tokenQR}`, una por mesa.
- El carrito se guarda en `localStorage`, con la clave `chitgo-carrito:{tokenQR}`, así aguanta una recarga y el
  ir y venir entre la carta y el pedido. Va atado al `tokenSesion`: si el back devuelve otra sesión, el carrito
  viejo se descarta. Se vacía cuando el pedido sale bien.
- Cada pedido lleva un `uuidCliente`, que se guarda junto con el carrito y se reusa solo en los reintentos de
  ese mismo pedido, también después de recargar. Si el carrito cambia, se genera otro. Así, si se corta la red o
  se toca dos veces, el back no crea otro.
- "Mi cuenta" (P-03) pide el estado completo a `GET /api/v1/public/sesion/estado`, con `X-Session-Token`, al
  entrar. Después se mantiene al día por STOMP: se conecta a `/ws` con el `tokenSesion` en el header
  `tokenSesion` del frame `CONNECT` y se suscribe a `/user/queue/pedido`. Un aviso solo dice que algo cambió:
  el front vuelve a pedir el estado completo, y lo mismo hace en cada reconexión (la conexión reintenta sola
  cada 3 segundos). La pantalla nunca se arma con los eventos.
- La carta escucha la misma cola (`useCartaEnVivo.ts`), y ahí sí mira el tipo del aviso: con `PLATO_BAJA` o
  `PLATO_DISPONIBLE` vuelve a pedir la carta, con `CUENTA_CERRADA` pasa a modo lectura con el aviso, y con
  `CAMBIO_DE_ANFITRION` vuelve a pedir el estado para ver si ahora el iniciador es este celular.

**Pantalla del salón** (pública, sin login): el token de la URL dice de qué local es. Pide los pedidos en curso,
se conecta a `/ws` con el token en el header `tokenPantalla` del frame `CONNECT` y se suscribe a
`/topic/local/{localId}/pantalla`, con el mismo criterio: cada aviso vuelve a pedir el GET.

## Para probar en local

Con el back levantado y con el perfil `dev`, la seed carga La Esquina. Estas son las URLs con sus tokens
(salen del encabezado de `db/dev/R__datos_de_prueba.sql` del back):

- Mesa 1: `http://localhost:5173/mesa/d4964b6b-fdae-4b4f-83e9-1c1e78a21723`
- Mesa 2: `http://localhost:5173/mesa/7ac79c59-b48d-4db2-8365-5c6a6565d9f4`
- Login del staff: `http://localhost:5173/staff/83f39b25-deac-4fde-80cc-4cfdf8117713`
- Login de Caja: `http://localhost:5173/staff/83f39b25-deac-4fde-80cc-4cfdf8117713/caja`
- Login del Admin: `http://localhost:5173/admin/login`

Quién entra con qué PIN, usuario o contraseña está en la tabla de
["Datos de prueba (dev)"](https://github.com/AlanWeishein/Chit-Go-Backend/blob/develop/README.md#datos-de-prueba-dev)
del README del back.

Si el navegador ya tiene la cookie de dispositivo de un mozo (la deja el login con usuario y contraseña y
dura 7 días), `/staff/{tokenStaff}` abre directo el PIN de ese mozo. Para entrar como Caja o Cocina, tocá
"Cambiar" y elegí el nombre de la lista. Un mozo sin la cookie que toca su nombre va directo a usuario y
contraseña, y de ahí entra.

Dos cosas de la seed para tener en cuenta:

- Entrar a una mesa que no tiene cuenta la abre, y ese celular queda como el iniciador, el único que puede
  pedir. Para volver a ser iniciador hay que usar otra mesa o volver a cargar la seed. Un segundo celular en
  la misma mesa ve la carta en modo lectura. Si el iniciador se va con "Me voy", la mesa pasa a otro celular
  conectado.
- La seed borra todos los datos de negocio y los carga de nuevo. Se pierden las cuentas y los pedidos que
  hayas probado a mano.

Y una del back para probar el cliente:

- En "Mi cuenta", un pedido recién mandado queda "En espera". Para verlo pasar a aprobado, en preparación,
  listo y servido hay que aprobarlo como Carla, cocinarlo como Hugo y servirlo como Juan, con sus pantallas
  (`/caja/pedidos`, `/cocina` y `/mozo`) o con curl. Para entrar con curl, `GET /api/v1/auth/sesion` deja la cookie
  `XSRF-TOKEN`, y después `POST /api/v1/auth/pin` con `{tokenStaff, usuarioId, pin}`. Los `usuarioId` salen de
  `GET /api/v1/public/staff/{tokenStaff}` y los PIN, de la tabla del README del back. Todos los `POST` llevan el
  header `X-XSRF-TOKEN` con el valor de esa cookie. Juan, sin la cookie de dispositivo, entra con
  `POST /api/v1/auth/mozo/login` y `{tokenStaff, nombreUsuario: "juan", password}`, que ya deja la sesión. Después:
  `POST /api/v1/caja/pedidos/{id}/aprobar`, `POST /api/v1/cocina/pedidos/{id}/en-preparacion` y `/listo`, y
  `POST /api/v1/mozo/pedidos/{id}/servido`.

Para pedir la cuenta (P-03d, P-03e y P-03f), en la mesa 1 como iniciador:

1. Mandá un pedido y entrá a "Mi cuenta". Con el pedido sin servir, "Pedir la cuenta" muestra "Todavía hay pedidos
   sin servir." y no llama al back.
2. Movelo hasta "Servido". El aviso se va solo.
3. "Pedir la cuenta" abre la confirmación con el total. "Volver" la cierra sin pedir nada. "Pedir la cuenta" da
   `204`, y "Mi cuenta" pasa a "Cuenta pedida". En la base, `cuenta.estado` queda `SOLICITADA` con `solicitada_en`,
   y hay un `aviso` de tipo `CUENTA_SOLICITADA`. Juan lo ve en `/mozo/avisos` y Carla ve la cuenta como solicitada
   en `/caja/cuentas`.
4. Con la cuenta pedida, un pedido nuevo desde "Agregar más platos" la vuelve a abierta y vuelve el botón.
5. Cuando Caja cierra la cuenta, el celular vuelve solo a la carta, en modo lectura y con el aviso. Al recargar o
   volver a escanear el QR, entra a una cuenta nueva de la mesa.

## Diseño

La dirección visual está en `DESIGN.md`. Los colores son la paleta "Chocolate y Menta", decidida el 09/10, y
están como tokens de Tailwind en `src/compartido/estilos/index.css`. Los colores nuevos van con estos tokens
(`bg-fondo`, `text-texto`, `border-secundario`…), no con colores sueltos.

| Token | Color | Para qué |
|---|---|---|
| `fondo` | `#F6F5F2` | Fondo de la pantalla |
| `tarjeta` | `#FFFFFF` | Tarjetas |
| `linea` | `#E4E0DA` | Separadores |
| `texto` | `#2A211D` | Texto principal |
| `secundario` | `#6E635C` | Texto de apoyo y bordes de los campos |
| `primario` | `#4B3027` | Botón principal, puntos del PIN llenos y anillo de foco |
| `primario-encima` | `#5E3E33` | Botón principal con el mouse encima |
| `primario-apretado` | `#3A241D` | Botón principal apretado |
| `texto-boton` | `#FFFFFF` | Texto sobre `primario` |
| `suave` | `#DCEDE4` | Resalte suave, como el hover |

Los botones llevan la clase `boton` y una de `boton-principal` o `boton-secundario`, definidas en el mismo
`index.css`, con el hover, el foco y el apretado. El detalle está en `DESIGN.md`.

Los títulos van en Fraunces SemiBold, y el resto del texto en Inter, con la clase `font-inter` (todos los roles
menos el mozo, que usa la fuente del sistema). Las dos se cargan desde Google Fonts en `index.html`: sin conexión
caen en Georgia y en la fuente del sistema.

En el acceso, el PIN también se escribe con el teclado físico (dígitos, Retroceso y Enter), y el foco con Tab
se ve con un anillo `primario` de 2 px (`foco`, en `MarcoAcceso.tsx`), porque el anillo del navegador depende del
sistema y puede quedar por debajo de 3:1.

## Ramas

`main` estable, `develop` en desarrollo, `feature/...` por tarea. PR a `develop`, lo revisa otro.

Cada PR a `develop` o a `main` corre `npm run build` en GitHub Actions (`.github/workflows/build.yml`), y
también cada push a `develop`. Si el check `build` sale en rojo, el PR no se mergea.

## Todavía no está

- La PWA: manifest, íconos y un service worker liviano que solo cachea archivos estáticos (sin modo offline
  para pedidos). Hoy `public/` no tiene nada. Con ella va el Web Push del mozo: el back manda los avisos, pero el
  front no se suscribe, y el mozo los ve solo con la app abierta.
- Las pantallas de Plataforma (el SuperAdmin): `/plataforma` dice "En construcción".
- El aviso de caja cerrada por inactividad (P-22c): `/staff/{tokenStaff}/caja?cerrada=inactividad` lo muestra, pero
  nada manda ahí cuando se corta la sesión de Caja.
- Probar desde el celular con la IP de la compu. Vite escucha solo en `localhost`: para entrar desde otro
  dispositivo hay que correr `npm run dev -- --host`. Por http con IP no existe `crypto.randomUUID()`: el carrito
  arma la clave del pedido con `crypto.getRandomValues` en su lugar, pero eso todavía no se probó en un celular.
