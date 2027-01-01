plugins {
    id("com.android.application")
}

android {
    namespace = "com.abinabraham.glassstack"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.abinabraham.glassstack"
        minSdk = 24
        targetSdk = 36
        versionCode = 5
        versionName = "1.0.4"
    }

    signingConfigs {
        getByName("debug") {
            // Pinned local debug keystore so every build shares one signer
            // cert and installs as an update over previous builds (keeping
            // WebView localStorage save data). Never commit the keystore.
            val pinned = file("../glass-stack-debug.keystore")
            if (pinned.exists()) {
                storeFile = pinned
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            // Debug-signed so the APK is directly installable for sideloading
            // (no release keystore to manage for a personal build).
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources {
            excludes += setOf(
                "/META-INF/{AL2.0,LGPL2.1}",
                "/META-INF/DEPENDENCIES",
                "/META-INF/LICENSE*",
                "/META-INF/NOTICE*"
            )
        }
    }
}
