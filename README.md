# cristina's fitness

Diario personal de Barre, piscina, gimnasio, HIIT, Flex y Cardio. HTML, CSS y JavaScript modular, sin build.

## Estado

Version 0.11.4: las barras semanales con actividad abren el dia correspondiente con desplazamiento suave, incluso si no se anotaron kcal. Las barras de dias sin actividad quedan desactivadas. El calendario permite elegir cualquier fecha. Se respeta la preferencia de movimiento reducido.

Version 0.11.3: las barras semanales muestran las kcal registradas por dia, apiladas por actividad y en proporcion al dia con mas kcal de esa semana. Sin estimaciones a partir de la duracion. Al elegir una fecha se conserva el calendario y solo se actualiza el resumen si cambia la semana. Se evita repetir la animacion de entrada y tocar la pestana activa conserva el scroll. Se mantiene el aviso flotante de 0.11.2.

Version 0.11.2: aviso de actualizacion flotante inferior inspirado en DEX, con cristal, entrada suave y accion compacta. Conserva idiomas, accesibilidad, proteccion de trabajo pendiente y la navegacion suave de0.11.1. Actualizacion consentida, aplazar, borradores de otra ventana y recarga offline comprobados en contextos aislados. Pendiente validar Safari/PWA en iPhone fisico.

Version 0.11.0: barra movil adaptativa, mas compacta y con mayor sombra al bajar, expandida y mas transparente al subir. Conserva lavanda, etiquetas y objetivos tactiles de al menos 44 px; permanece expandida con movimiento reducido. Sin alterar datos ni colores de actividad. Deteccion automatica de actualizaciones como DEX al abrir, volver a la app o recuperar conexion, con Actualizar/Mas tarde en espanol e ingles. Solo se ofrece cuando la descarga offline esta lista; activacion y recarga requieren aceptacion y no interrumpen formularios, entrenamientos, temporizadores ni operaciones protegidas. Otra pestana no se recarga al actualizar esta. Sin borrar datos ni cerrar la cuenta. 33/33 pruebas Edge y tres enfocadas WebKit, incluido scroll adaptativo, geometria, accesibilidad, dos workers reales, borrador de otra pestana, persistencia y offline. Safari/PWA fisico pendiente. Las instalaciones anteriores necesitaran cargar este detector una vez al cerrar y reabrir sin trabajo activo tras el despliegue.

Version 0.10.0: Liquid Glass adaptado de REAWAKEN a la identidad de Cristina. Navegacion movil flotante con cristal lavanda, borde iluminado e indicador que se desliza entre las tres vistas; cabecera y pie de las hojas con desenfoque suave. Se conservan tipografia, fondos claros, seis colores de actividad, formularios solidos, regalos y datos. Alternativas opacas sin backdrop-filter, con transparencia reducida o contraste alto; movimiento reducido y colores forzados respetados. Sin cambios en Supabase ni en la estrategia offline. Pendiente validacion fisica en iPhone.

Validacion local 0.10.0: 31/31 pruebas Edge y tres pruebas enfocadas WebKit aprobadas. Incluyen geometria 320-1440 px, indicador alineado y movimiento reducido, contraste alto, colores originales exactos, formularios, persistencia y flujo offline con cuenta ficticia/reconexion. Las pruebas con nube simulada no sustituyen guardado y recuperacion supervisados con cuenta real.

Version 0.9.2. Por preferencia del usuario, los desplegables de duracion se sustituyen por dos campos numericos Horas/Minutos como en el editor de REAWAKEN, con escritura directa, teclado numerico y cifras centradas. Piscina, Gimnasio, Flex y Cardio conservan el total en minutos para historial, respaldo y Supabase. Entre 1 minuto y 24 horas, o ambos vacios; Barre y HIIT mantienen sus clases fijas de 60 minutos. Sin cambios en colores, datos ni cuentas. La suite Edge 30/30 paso antes del ajuste; tras sustituir los controles pasan tres pruebas enfocadas Edge y las mismas tres WebKit, incluidos teclado, decimales/negativos rechazados, limites, idiomas, recarga y geometria 320/402/440/1440. Pendiente comprobacion fisica en iPhone.

Offline y nube: tras una primera carga y acceso con conexion, la cuenta puede abrir su copia local sin red. Cada guardado del diario se conserva localmente antes de programar envio automatico a Supabase; los pendientes se reintentan al recuperar conexion o volver a la app. Sin cuenta, los cambios son solo locales. Un conflicto requiere elegir copia; no se sobrescribe silenciosamente la revision remota. Esto es sincronizacion de la copia vigente, no un historial automatico de backups ni una garantia de ejecucion con la app cerrada por iOS. Pruebas con nube simulada aprobadas; guardado y recuperacion supervisados con la cuenta real siguen pendientes.

### Version anterior

Version 0.9.1: correccion de nombre Heat a HIIT en actividad y metas, en espanol e ingles. Registrar presenta seis accesos en dos filas de tres: Barre, Piscina, Gimnasio / HIIT, Flex, Cardio. Fondo blanco, borde suave y texto normal como antes; se conservan los colores originales de los iconos de Barre, Piscina y Gimnasio. HIIT, Flex y Cardio usan rosa, turquesa y ocre suaves. Flex mantiene el mismo turquesa en calendario y barras. Su duracion es editable. HIIT conserva el identificador interno heat y las clases de 60 minutos de los registros anteriores. Los dias mixtos apilan minutos por tipo sin cambiar totales ni registros.

No se agregan recompensas por defecto: permanecen las 14 existentes y todas las personalizaciones. El editor permite crear o editar objetivos independientes de clases de HIIT, sesiones de Flex y sesiones de Cardio. Las metas antiguas de Barre/HIT siguen contando Barre y HIIT; no se reinterpretan premios ganados. Se conservan respaldo, persistencia y traducciones de las nuevas opciones. En 0.9.0 pasaron la suite completa Edge 29/29 y tres pruebas enfocadas WebKit para accesos/registro de Flex, metas editables y barras. Geometria y capturas en espanol/ingles a 320/402/440/1440 px. La prueba de accesos tambien verifica fondo blanco, colores exactos y peso normal del texto. La correccion 0.9.1 pasa tres pruebas enfocadas Edge de accesos, metas y compatibilidad.

Ajustes > Idioma permite elegir Espanol o English y conserva la eleccion por dispositivo, tambien offline. La preferencia no altera el diario ni su sincronizacion; los nombres, notas y regalos personalizados se mantienen tal como se escribieron. Nombre instalable y arranque nativo: cristina's fitness. La marca de navegacion es cristina. en minusculas, con el punto original #a991bf; bienvenida, perfil y firmas conservan Cristina como nombre personal. Mis recompensas ya no ofrece Ver celebracion de ejemplo; las celebraciones de logros ganados y sus imagenes compartidas siguen disponibles. El flujo de arranque sigue el criterio de DEX: imagen nativa de iOS y despues indicadores de interfaz mientras carga, sin una segunda imagen o titulo de marca en la web. Se elimina la espera de fuentes/decodificacion del antiguo splash. Estado/reintento solo aparecen si tarda mas de 30 segundos. Durante el fundido se ocultan el diario y la bienvenida para que no aparezcan superpuestos; se conserva el acceso obligatorio sin cuenta.

Formularios, diario, progreso e imagenes compartidas muestran calorias totales. Los valores historicos se conservan sin conversion: no se pueden deducir calorias totales a partir de activas. El nombre de un acceso ya instalado en iOS puede conservar el anterior; comprobarlo sin borrar datos ni reinstalar con pendientes. La categoria gym se muestra como Gimnasio/Gym; heat se muestra como HIIT, sin cambiar identificador ni progreso. Cache versionada sin forzar recargas de sesiones abiertas. Primera apertura sin datos de ejemplo: actividades, rutinas y premios ganados vacios; solo las 14 recompensas estan preparadas. En navegador movil solo aparece la guia de instalacion; al abrir desde inicio, el acceso ocupa toda la pantalla y es obligatorio. Una sesion guardada se recupera sin volver a pedir acceso. Los diarios existentes no se vacian.

Cliente oficial Supabase 2.116.0 incorporado como activo local. SQL creado y prueba de aislamiento ejecutada correctamente en el proyecto acordado. Implementados acceso por correo/contrasena, guardado por cuenta, cambios pendientes, conflictos y recuperacion. Suite: 26 pruebas Edge aprobadas, incluidos idiomas, datos personalizados, entrenamiento activo, arranque offline, guardado, recarga y reconexion con cuenta ficticia. La prueba de edicion historica usa una fecha relativa y navega al periodo correspondiente. La transicion de carga se verifica por fotogramas, con animacion activa, en doce aperturas/recargas por motor. Edge y WebKit verifican ausencia de logo web, indicadores no vacios, estabilidad al cargar fuentes y reducir la altura del viewport, acceso protegido y movimiento reducido a 320/402/440/874/956/1440 px. Las tres pruebas enfocadas WebKit de arranque pasan; el offline con cuenta sigue limitado por su ejecutable automatizado. La prueba de metadatos fuerza un manifiesto Cri en cache y verifica recuperacion del nombre actual online/offline sin alterar el diario. Pendientes el menu Anadir al inicio y la transicion nativa reales en iPhone, y el guardado/recuperacion controlados con la cuenta real. Un commit no confirma el despliegue: verificar la version cargada en Pages.

Nombre al anadir a inicio: cristina's fitness, mediante metadatos de Apple y manifiesto con rutas relativas. El service worker guarda solo activos estaticos del mismo origen y ruta, nunca respuestas de Supabase ni credenciales. Permite abrir y guardar offline despues del primer acceso con conexion, con la cache descargada y la copia de cuenta conservada. Los pendientes se reintentan al recuperar conexion. Iniciar sesion por primera vez, sincronizar y abrir enlaces externos requiere internet; cerrar sesion vuelve a exigir acceso. El almacenamiento local no esta cifrado ni permite comprobar revocaciones del servidor sin red. No borrar datos del sitio antes de sincronizar o exportar un respaldo. Mis recompensas revela las dos entradas pendientes en orden fijo. Mi cuenta distingue copia recuperada, pendientes y confirmacion remota.

Manifiesto, iconos de instalacion e imagenes de arranque usan URLs versionadas para evitar reutilizar metadatos antiguos. El manifiesto consulta la red cuando esta disponible y conserva respaldo offline. La identidad de la app (id/start_url/scope) no cambia. Una copia instalada o una captura que conserve iOS puede seguir mostrando el nombre anterior hasta que el sistema la actualice; no se garantiza renombrado automatico de accesos existentes.

Restaurado el icono disenado con la c de Georgia, en PNG opaco de 180/192/512 px, apple-touch-icon y variante maskable. Imagenes nativas de arranque para iPhone 16 Pro y 17 Pro Max, vertical/horizontal; otros dispositivos usan la pantalla web. En Safari/Android movil la guia ocupa la entrada y no permite acceder al diario ni iniciar sesion. En standalone el acceso sin cuenta es obligatorio, sin cierre ni escape al diario. En escritorio se conserva el acceso local opcional. La carga acota la espera visual y ofrece reintentar si tarda mas de 30 segundos. No cambia la cuenta ni descarta formularios para mostrar instrucciones. Las actualizaciones de cache no fuerzan recargas de clientes abiertos.

Primer logro por una clase de Barre/HIT: "¡Felicidades!" y "Esto es solo el comienzo: a partir de ahora vienen más regalos.", sin canje pendiente. Solo se migra el texto anterior exacto de fabrica si no se ha ganado; las personalizaciones y premios ganados se conservan. Despues: Hersheys, mazapan, Yogs, Bubble Tea, Myka, Cine, Kimchis, Hikari, Riverside, Nacion Sushi, PF Changs, restaurante a eleccion y playa. Las metas siguen siendo independientes por disciplina; el orden visible ya no cambia con el porcentaje de progreso. Se conservan Myka/Yogs renombrados. No se repueblan listas vacias o completamente personalizadas. El restaurante nuevo parte de 60 sesiones gym, editable.

El cierre del fondo exige pulsacion iniciada y terminada fuera de la hoja, evitando clics retargeteados de selectores. Los cambios de otra pestana se aplazan durante un formulario o la lista de edicion; no interrumpen la seleccion ni sobrescriben el borrador.

## Ejecutar y probar

En Progreso > Compartir puedes guardar el resumen o exportar un calendario anual en PNG con un mosaico por mes y los colores de cada actividad.
Al publicar una versión nueva, vuelve a abrir la app instalada con conexión para que compruebe la actualización; puedes instalarla con el aviso Actualizar.

```powershell
python -m http.server 60150 --bind 127.0.0.1
```

Abrir http://127.0.0.1:60150/.

```powershell
python -m unittest test_app -v
```

Las pruebas requieren Python, Playwright y Edge. Usan contextos aislados con datos ficticios.

Los activos ya estan generados. Para regenerarlos en Windows: `python generate_assets.py`, con Pillow y las fuentes Georgia instaladas en Windows, mas Manrope local. No se redistribuyen archivos de fuentes de Windows.

El catalogo de idiomas esta en `i18n.js`, incluido en la cache del service worker. Las plantillas traducen los textos estaticos antes de insertar valores dinamicos; no pasar notas, nombres personalizados ni contenido de formularios al traductor. La app no necesita nuevas dependencias ni build.

## Preparar Supabase

1. Iniciar sesion directamente en https://supabase.com/dashboard y elegir el proyecto acordado. No crear otro proyecto ni modificar configuracion global de autenticacion.
2. En SQL Editor, abrir una consulta nueva y ejecutar completo `supabase/001_cris_diary.sql` una sola vez. Crea exclusivamente `public.cris_diaries`, sus politicas RLS y `public.cris_save_diary`.
3. Ejecutar completo `supabase/002_verify_isolation.sql` en otra consulta. Debe terminar sin errores. Comprueba permisos, lectura/escritura por propietario, rechazo entre cuentas, revision obsoleta, reintentos y rechazo de datos demo. Todos los registros ficticios se revierten con ROLLBACK; no crea usuarios en Auth ni toca tablas de otra app.
4. Si cualquiera falla, detenerse y revisar el error. No desactivar RLS ni repetir con modificaciones improvisadas. El primer archivo falla si los objetos ya existen, para no sobrescribirlos.
5. El cliente ya esta configurado en `cloud-config.js` con la URL del proyecto y su clave publicable. Nunca usar claves secretas, service_role, contrasena de base de datos ni tokens personales en el frontend o GitHub.

El diario se conserva como un documento JSON por usuario para mantener juntos historiales, rutinas, series, preferencias y premios. El backend acepta hasta 5 MiB por documento y rechaza datos demo. La app continuara validando su estructura completa.

Cada fila pertenece a `auth.uid()`. Las cuentas no pueden leer ni modificar filas ajenas; anon no tiene acceso. Las escrituras de la app deben usar `cris_save_diary(payload, expected_revision, mutation_id)`, no un upsert directo: una revision obsoleta provoca conflicto en vez de sobrescribir cambios. Reintentar con el mismo identificador y contenido reconoce el ultimo guardado.

No se crean triggers ni claves foraneas en Auth. El propietario se identifica mediante el JWT y RLS; borrar una cuenta de Auth no elimina automaticamente su diario. La limpieza de esas filas requiere una operacion administrativa explicita. Restaurar un diario vacio es una actualizacion, no un DELETE publico.

En Ajustes > Mi cuenta, iniciar sesion con una cuenta de Supabase Auth; el login administrativo del dashboard no equivale al login del diario. La creacion inicial de la cuenta se hace directamente en Authentication > Users del dashboard. No hay registro publico ni recuperacion de contrasena dentro de esta version; administrar el acceso desde Supabase sin cambiar configuracion global de otras apps.

El guardado local usa `cristina.diary.account.v1.<user-id>` por cuenta. Sesion de Auth exclusiva `cristina.auth.v1`, sin reutilizar claves ni sesiones de otra app. El diario local original no se migra automaticamente: Vincular diario local exige confirmacion, cuenta vacia y datos no demo. Los cambios se guardan primero localmente y se envian despues; solo se indica Guardado en la nube tras confirmacion remota. Cerrar sesion conserva la copia y sus pendientes, y usa cierre local de esa sesion de Auth.

Ante conflicto, elegir explicitamente la copia que se conserva. Antes se guarda una copia local de recuperacion, descargable desde Mi cuenta. La nube se consulta al iniciar/abrir la cuenta o al pulsar Sincronizar; no hay colaboracion en tiempo real. Exportar un respaldo antes de borrar almacenamiento local, cambiar de telefono o resolver un conflicto importante.

## GitHub y Pages

Repositorio publico: https://github.com/miguelr1881/cris-fitness-tracker. Pages activo: https://miguelr1881.github.io/cris-fitness-tracker/. Crear commits exclusivamente desde la web de GitHub.

El codigo y la lista de regalos seran publicos. El PIN local solo oculta la edicion en la interfaz: no es autenticacion ni protege secretos. Los datos privados del diario nunca deben incluirse en el repositorio.

Archivos publicos autorizados por la web: `index.html`, `manifest.webmanifest`, `styles.css`, `app.js`, `store.js`, `training.js`, `rewards.js`, `reward-ui.js`, `cloud.js`, `sync.js`, `cloud-config.js`, `supabase.min.js`, `SUPABASE-LICENSE.txt`, `lucide.min.js`, `manrope.ttf`, `FONT-LICENSE.txt`, `README.md`, `.gitignore`, `test_app.py` y la carpeta `supabase`. No subir respaldos JSON, datos de navegador, capturas, archivos de entorno ni carpetas temporales. La subida web no aplica `.gitignore`: seleccionar los archivos expresamente.

Activos de arranque adicionales: `launch.js`, `sw.js`, `generate_assets.py`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `launch-1206x2622.png`, `launch-2622x1206.png`, `launch-1320x2868.png` y `launch-2868x1320.png`. Conservar sus rutas relativas para Pages.

Pages ya publica main/root. No repetir la activacion ni cambiar el sitio de otra app. Tras actualizar, comprobar la version desplegada y los activos; no confundir un commit con un despliegue terminado.

GitHub Pages y el origen local tienen almacenamientos separados. Antes de pasar a la URL publicada, conservar el respaldo; no asumir que los datos locales apareceran alli hasta importar o verificar la recuperacion desde Supabase.