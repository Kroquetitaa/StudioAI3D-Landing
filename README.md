# StudioAI 3D · Landing de producto

Sitio de [StudioAI 3D](https://studioai3d.com/). Abre el archivo index.html o sirve esta carpeta por HTTP. La web y las demos funcionan sin conexión a la aplicación. La generación de escenas requiere el software de escritorio.

## Contenido

- La portada, los textos y los enlaces están en `index.html`. El estilo y la adaptación a pantallas pequeñas se definen en `assets/styles.css`.
- `assets/island.js` crea el faro en Three.js. `assets/hero.js` controla la iluminación y la construcción. `assets/studio.js` gestiona la galería del escritorio, las vistas del castillo y el recorrido guiado del faro. El recorrido usa cuatro puntos de observación y admite ratón, gestos y teclado. La versión sin WebGL muestra una imagen estática.
- Las seis capturas de la aplicación en `assets/frames/studio-*.webp` usan una escena de muestra con estados de trabajo simulados. El plano es orientativo. Los ejemplos de cine y recorridos se han preparado a partir de las muestras del proyecto.
- La lámina interactiva del faro y la comparación de color se implementan en assets/workbench.js y assets/workbench.css. Las cotas del faro son ilustrativas. Los filtros se aplican solo al fotograma de muestra.
- `assets/showcase.js` contiene los diez perfiles, los datos de las películas y los fotogramas elegidos. `assets/media.js` vincula cuatro películas y dos simulaciones. Los seis vídeos se cargan al reproducirlos y conservan el sonido original en AAC estéreo.
- `assets/estimator.js` reproduce la fórmula base de `puestos.estimar`, sin el historial local del usuario. Mantén sincronizados los valores de tamaños, rondas, revisión y fases al cambiar el motor. Los ejemplos medidos se indican por separado.
- `assets/formats.js` describe las salidas. En la aplicación, el vídeo MP4 se genera en Cine o Física. El montaje en Unity requiere importar el archivo manualmente.
- `assets/vendor/licenses.txt` recoge las licencias de los recursos de terceros.

## Descargas

La portada y las tres guías comparten el menú y el aviso de lanzamiento. Cada botón de descarga muestra la disponibilidad de la versión 1.0.0 BETA para Windows y macOS el 10 de enero de 2027. El aviso se mantiene hasta que se sustituyan los botones por enlaces a instaladores publicados. La opción «Ver interfaz» abre la demostración HTML de la plataforma correspondiente.

## Idiomas

La portada y las guías comparten el selector de `assets/language.js`. La URL acepta `?lang=es`, `?lang=en-GB`, `?lang=en-US`, `?lang=de` y `?lang=fr`. La preferencia queda guardada en el navegador. La demo de escritorio y el contenido de los vídeos y capturas conservan su idioma original.

Al editar un texto, actualiza su clave española en `assets/translations.js` y las cuatro traducciones en el orden indicado en la primera línea. Para texto generado con cifras o variables usa `window.studioText()` en cada fragmento y `window.studioLang` para el formato. Comprueba en pantalla las dos variantes de inglés, las guías, el aviso y el formulario.

## Lista de espera

En Cloudflare Pages, abre el proyecto `studioai3d` y comprueba en **Settings → Bindings** que producción tenga una base D1 vinculada con el nombre `WAITLIST`. Si cambias el vínculo, vuelve a desplegar. La primera petición válida crea las tablas que falten. Para probar en local, usa Node.js 24 y ejecuta `node --test tests/waitlist.test.mjs tests/admin.test.mjs`. Las pruebas usan SQLite en memoria y direcciones ficticias.

`_routes.json` limita la ejecución de `_worker.js` a `/api/waitlist`, `/admin` y `/admin/*`. El formulario envía por POST el correo, idioma y consentimiento para la newsletter. Las bajas y los cambios de preferencias requieren la clave original. D1 guarda su hash. Las respuestas públicas no revelan si el correo ya estaba registrado.

Para consultar los totales sin mostrar direcciones, ejecuta en la consola de D1 `SELECT locale, COUNT(*) AS altas, SUM(newsletter) AS newsletter FROM waitlist GROUP BY locale;`. La lista registra las altas. El envío del aviso de lanzamiento se gestiona por separado. Para la newsletter usa únicamente filas con `newsletter = 1`. No incluyas exportaciones de D1 en el repositorio ni en la carpeta pública.

## Correo de bienvenida

El remitente es `StudioAI 3D <beta@studioai3d.com>`. La recepción y el envío se configuran por separado. Mantén activo Email Routing para recibir las respuestas. Para enviar, verifica el dominio en Resend y define `RESEND_API_KEY` como secreto de producción de Cloudflare Pages con permiso de solo envío restringido a ese dominio. Vuelve a desplegar para aplicar el secreto. No se debe compartir esta clave con el navegador ni con Gmail.

Cada alta nueva puede generar un único mensaje de bienvenida en el idioma seleccionado, incluso si se deja desmarcada la newsletter. El mensaje contiene un enlace de baja que requiere confirmación. Sin el secreto de producción se registran las altas y se omite el correo. Activarlo no envía automáticamente a direcciones registradas mientras estuvo desactivado.

La consulta `SELECT state, last_status, COUNT(*) FROM waitlist_welcome GROUP BY state, last_status;` muestra los totales sin direcciones. El estado `accepted` indica que el proveedor aceptó el mensaje. La entrega se comprueba en el proveedor. Los errores temporales quedan pendientes de hasta tres reintentos durante las 23 horas siguientes. Se aprovechan las siguientes solicitudes de alta para procesarlos con la misma clave de idempotencia. Una baja elimina el registro de envío asociado.

## Panel privado

Abre `https://studioai3d.com/admin/`, escribe el correo del propietario y usa el código en el mismo navegador. El código caduca en diez minutos, admite cinco intentos y solo sirve una vez. Una sesión dura ocho horas como máximo. Al iniciar otra se invalida la anterior. Para revocar inmediatamente el acceso desde D1, ejecuta `DELETE FROM admin_sessions; UPDATE admin_codes SET used=1;`.

El único registro de `admin_owner` lo gestiona la persona titular de Cloudflare desde D1. No se crea desde la web. El panel requiere el dominio oficial, el vínculo `WAITLIST`, el esquema de altas y el secreto de producción `RESEND_API_KEY`. En una instalación nueva inicializa el registro en la consola privada de D1 y sustituye el ejemplo por el correo verificado del titular. Nunca subas el dato real a Git.

```sql
CREATE TABLE IF NOT EXISTS admin_owner (id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL UNIQUE);
INSERT INTO admin_owner (id, email) VALUES (1, 'titular@example.com') ON CONFLICT(id) DO NOTHING;
```

El resumen cuenta los contactos activos y agrupa por fecha de alta en UTC. Una baja elimina el registro de la serie. La newsletter usa el consentimiento actual. Reserva el aviso de lanzamiento para comunicar la disponibilidad de la beta. El idioma filtra el público y el pie de correo. Redacta el texto en el idioma que quieras enviar.

«Enviarme prueba» solo envía al propietario. La revisión prepara los contactos que disponen de enlace de baja y pide confirmación del recuento. El borrador vence a los 30 minutos. Mantén abierta la pestaña durante el envío por lotes. Ante una interrupción, continúa desde Correos para evitar empezar otra campaña. Se revisan las bajas y preferencias antes de cada envío. Un estado aceptado indica que Resend ha recibido la solicitud. Comprueba los eventos de entrega en el proveedor.

## Escena interactiva

La portada simula el trabajo de tres agentes sobre el diorama. La cinemática de cuatro tomas y el juego Guardia del faro usan la misma escena de Three.js. Con movimiento reducido, inicia la construcción con el botón Construir. El juego admite teclado y controles táctiles.

## Publicación

Publica con el flujo de GitHub Actions. Este ejecuta `node tools/pack-admin.mjs DIRECTORIO_PUBLICO` sobre la copia aislada de publicación y después `node tools/version-assets.mjs DIRECTORIO_PUBLICO`. El empaquetador incluye las vistas dentro del Worker. Mantén `admin/`, las pruebas y las herramientas fuera de la carpeta de archivos estáticos. El script añade la versión de cada CSS y JavaScript a su URL para evitar que un navegador mezcle el menú nuevo con estilos anteriores. GitHub Actions lo ejecuta al preparar la carpeta pública.

El flujo de GitHub Actions en .github/workflows/deploy.yml se ejecuta al subir cambios a develop. Valida la sintaxis de los scripts y prepara una carpeta de publicación con la portada, las guías, las demos, los recursos y los archivos de configuración de Pages. GitHub también permite iniciarlo manualmente en develop.

El entorno de GitHub Actions `studioai3d-production` solo permite la rama `develop`. El identificador `CLOUDFLARE_ACCOUNT_ID` es un secreto del repositorio. La credencial `CLOUDFLARE_API_TOKEN` debe guardarse como secreto del entorno con permiso de escritura en Pages. El permiso de Cloudflare abarca los proyectos de Pages de la cuenta. Nunca guardes los valores en este repositorio. Si falta una credencial, el paso de publicación falla y el sitio anterior permanece disponible.

Wrangler sube la carpeta al proyecto studioai3d. En este proyecto de carga directa, Cloudflare llama main al destino de producción. En GitHub la única rama de origen es develop. El último paso comprueba el identificador de despliegue en la portada de https://studioai3d.com y la respuesta de la ruta de altas.

Al cambiar una dirección pública, actualiza las URL canónicas, los enlaces entre guías y sitemap.xml. Si añades nuevos directorios en la raíz, inclúyelos en la lista de publicación del flujo.
