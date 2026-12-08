# Compilación para Android

Instala un JDK y el SDK de Android con la plataforma 34 y Build Tools 34.0.0. Define `ANDROID_HOME` con la ruta al SDK.

```sh
npm ci
npm run build
npm run build:apk
```

El último comando compila el contenedor WebView desde `android-apk/`, incluye el juego y los modelos 3D para uso sin conexión y escribe `ISEKAI.apk`. El manifiesto apunta a Android 14 y el mínimo es Android 8.0 (API 26). El empaquetador verifica la integridad del APK y sus firmas v2 y v3.

Para instalaciones de SDK con rutas personalizadas, `ISEKAI_ANDROID_BUILD_TOOLS` admite el directorio de Build Tools y `ISEKAI_ANDROID_JAR` admite la ruta a `android.jar`. En un entorno con JRE, `ISEKAI_ECJ_JAR` permite usar el compilador Eclipse ECJ.

## Firma local y actualización

La primera compilación crea la clave en `android-apk/signing/isekai-demo.keystore`. Conserva esa clave para que Android permita actualizar una instalación existente. Usa `ISEKAI_APK_KEY_PASSWORD` para configurar la contraseña local si corresponde. La clave y el APK están excluidos de Git.

El APK está pensado para instalación directa. La comprobación de empaquetado verifica el manifiesto, los recursos, DEX y la firma. La instalación, el rendimiento y los controles en Android se comprueban en un dispositivo.
