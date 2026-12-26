# StudioAI 3D · Landing de producto

Sitio estático de [StudioAI 3D](https://studioai3d.com/). Abre el archivo index.html o sirve esta carpeta por HTTP. La web y las demos funcionan sin conexión a la aplicación. La generación de escenas requiere el software de escritorio.

## Contenido

- La portada, los textos y los enlaces están en `index.html`. El estilo y la adaptación a pantallas pequeñas se definen en `assets/styles.css`.
- `assets/island.js` crea el faro en Three.js. `assets/hero.js` controla la iluminación y la construcción. `assets/studio.js` gestiona la galería del escritorio, las vistas del castillo y el recorrido guiado del faro. El recorrido usa cuatro puntos de observación y admite ratón, gestos y teclado. La versión sin WebGL muestra una imagen estática.
- Las seis capturas de la aplicación en `assets/frames/studio-*.webp` usan una escena de muestra con estados de trabajo simulados. El plano es orientativo. Los ejemplos de cine y recorridos se han preparado a partir de las muestras del proyecto.
- `assets/showcase.js` contiene los nueve perfiles, los datos de las películas y los fotogramas elegidos. `assets/media.js` vincula cuatro películas y dos simulaciones. Los seis vídeos se cargan al reproducirlos y conservan el sonido original en AAC estéreo.
- `assets/estimator.js` reproduce la fórmula base de `puestos.estimar`, sin el historial local del usuario. Mantén sincronizados los valores de tamaños, rondas, revisión y fases al cambiar el motor. Los ejemplos medidos se indican por separado.
- `assets/formats.js` describe las salidas. En la aplicación, el vídeo MP4 se genera en Cine o Física. El montaje en Unity requiere importar el archivo manualmente.
- `assets/vendor/licenses.txt` recoge las licencias de los recursos de terceros.

## Descargas

Los dos HTML de `downloads/` son demos de la interfaz del faro. El navegador usa `downloads/offline.js` para guardarlas cuando se abre la página desde el disco. Las funciones de creación del escritorio no se ejecutan desde la web.

En `releases.js` se puede configurar una ruta de instalador para Windows en `win` y para macOS en `mac`. Debe ser una ruta dentro de `downloads/` o una dirección HTTPS. Deja en blanco cualquier plataforma sin versión publicada. Al configurar un instalador aparecerá un botón adicional junto a la descarga de la demo.

## Escena interactiva

La portada simula el trabajo de tres agentes sobre el diorama. La cinemática de cuatro tomas y el juego Guardia del faro usan la misma escena de Three.js. Con movimiento reducido, inicia la construcción con el botón Construir. El juego admite teclado y controles táctiles.

## Publicación

La rama develop contiene solo la web. El despliegue de Cloudflare Pages es directo y no tiene compilación. Publica el contenido de la raíz del sitio, excluyendo metadatos de Git y este README. Al modificar una dirección pública, revisa las etiquetas canónicas, los enlaces entre las tres guías y sitemap.xml. Los vídeos se cargan bajo demanda. Las descargas de Windows y macOS son demostraciones HTML de la interfaz.
