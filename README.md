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

La portada y las tres guías comparten el menú y el aviso de lanzamiento. Cada botón de descarga muestra la disponibilidad de la versión 1.0.0 BETA para Windows y macOS el 10 de enero de 2027. El aviso se mantiene hasta que se sustituyan los botones por enlaces a instaladores publicados. La opción «Ver interfaz» abre la demostración HTML de la plataforma correspondiente.

## Escena interactiva

La portada simula el trabajo de tres agentes sobre el diorama. La cinemática de cuatro tomas y el juego Guardia del faro usan la misma escena de Three.js. Con movimiento reducido, inicia la construcción con el botón Construir. El juego admite teclado y controles táctiles.

## Publicación

El flujo de GitHub Actions en .github/workflows/deploy.yml se ejecuta al subir cambios a develop. Valida la sintaxis de los scripts y prepara una carpeta de publicación con la portada, las guías, las demos, los recursos y los archivos de configuración de Pages. GitHub también permite iniciarlo manualmente en develop.

Para publicar se usan los secretos de Actions CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN. El token necesita el permiso de edición de Cloudflare Pages en la cuenta del proyecto. Mientras falte alguno, solo se ejecutan las comprobaciones y aparece un aviso en el resumen del flujo. Nunca guardes los valores en este repositorio.

Wrangler sube la carpeta al proyecto studioai3d. En este proyecto de carga directa, Cloudflare llama main al destino de producción. En GitHub la única rama de origen es develop. El último paso contrasta la portada de https://studioai3d.com con la del commit.

Al cambiar una dirección pública, actualiza las URL canónicas, los enlaces entre guías y sitemap.xml. Si añades nuevos directorios en la raíz, inclúyelos en la lista de publicación del flujo.
