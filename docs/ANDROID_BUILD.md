# Compilación para Android

Instala un JDK y el SDK de Android con la plataforma 34 y Build Tools 34.0.0. Define `ANDROID_HOME` con la ruta al SDK.

```sh
npm ci
python3 -m pip install numpy scipy Pillow
npm run build:world-detail
npm run build
npm run build:apk
```

`build:world-detail` requiere Python 3 y FFmpeg con libvorbis. Genera texturas originales WebP sin pérdida de 4096 × 4096 con variantes de 1024 × 1024 para Android y audio en `public/world-detail/`. El directorio generado se excluye de Git. El empaquetador comprueba que estén los 114 mapas PBR y los seis ambientes y que la edición offline supere los 100 MB.

El último comando compila el contenedor WebView desde `android-apk/`, incluye el juego y los modelos 3D para uso sin conexión y escribe `ISEKAI.apk`. El manifiesto apunta a Android 14 y el mínimo es Android 8.0 (API 26). El empaquetador verifica la integridad del APK y sus firmas v2 y v3.

Para instalaciones de SDK con rutas personalizadas, `ISEKAI_ANDROID_BUILD_TOOLS` admite el directorio de Build Tools y `ISEKAI_ANDROID_JAR` admite la ruta a `android.jar`. En un entorno con JRE, `ISEKAI_ECJ_JAR` permite usar el compilador Eclipse ECJ.

## Firma local y actualización

La primera compilación crea la clave en `android-apk/signing/isekai-demo.keystore`. Conserva esa clave para que Android permita actualizar una instalación existente. Usa `ISEKAI_APK_KEY_PASSWORD` para configurar la contraseña local si corresponde. La clave y el APK están excluidos de Git.

El APK está pensado para instalación directa. La comprobación de empaquetado verifica el manifiesto, los recursos, DEX y la firma. La instalación, el rendimiento y los controles en Android se comprueban en un dispositivo.

La validación estricta usa MB decimales y exige un APK de 750–1024 MB. Los topes son 850 MB para texturas, 90 MB para modelos y animaciones, 80 MB para audio, 40 MB para datos y shaders, 40 MB para código y 64 MB de margen. `ISEKAI_STRICT_QUALITY=1 npm run build:apk` comprueba el presupuesto del artefacto firmado.

Para Google Play, el APK de instalación directa y el Android App Bundle (AAB) son entregables distintos. El módulo base del AAB tiene un límite de descarga comprimida de 200 MB. Una edición de 750–1024 MB requiere distribuir los recursos grandes en paquetes de Play Asset Delivery y probar el montaje de sus archivos en el WebView. Este repositorio genera el APK firmado para instalación directa. La publicación en Play requiere generar y probar el AAB por separado.

### APK compacto para Android

`ISEKAI_APK_COMPACT=1 ISEKAI_STRICT_QUALITY=1 npm run build:apk` genera `ISEKAI-compact.apk` con un presupuesto de 100–325 MB. Usa Chromium local (`CHROME_BIN` permite indicar su ruta) y Pillow para preparar los mapas de 2048 px que el perfil Ultra de Android ya generaba al cargarlos. Cada mapa se codifica como WebP sin pérdida y se compara píxel a píxel con el resultado del lienzo antes de firmar. Los mapas móviles de 1024 px, el audio y los modelos se copian directamente. Los originales de 4096 px siguen disponibles para la edición completa y la web.
