import org.gradle.api.tasks.Sync

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val releaseStoreFile = providers.environmentVariable("ANDROID_KEYSTORE_PATH").orNull
val releaseStorePassword = providers.environmentVariable("ANDROID_KEYSTORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("ANDROID_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("ANDROID_KEY_PASSWORD").orNull
val releaseSigningValues = listOf(releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword)
val hasReleaseSigningValues = releaseSigningValues.any { !it.isNullOrBlank() }
val hasCompleteReleaseSigningValues = releaseSigningValues.all { !it.isNullOrBlank() }
require(!hasReleaseSigningValues || hasCompleteReleaseSigningValues) {
    "Release signing requires ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD."
}
/* Versión: se cambia solo aquí y solo sube. 1.5.0 -> 10500. Las compilaciones viejas llegaron al código 84. */
val appVersion = "1.5.0"
val appVersionCode = appVersion.split(".").map { it.toInt() }.let { (major, minor, patch) -> major * 10000 + minor * 100 + patch }

android {
    namespace = "mx.chiaplast.mantenimiento"
    compileSdk = 35
    defaultConfig {
        applicationId = "mx.chiaplast.mantenimiento"
        minSdk = 31
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersion
        manifestPlaceholders["appLabel"] = "Chiaplast Mantenimiento"
    }
    signingConfigs {
        if (hasCompleteReleaseSigningValues) {
            create("release") {
                storeFile = file(requireNotNull(releaseStoreFile))
                storePassword = requireNotNull(releaseStorePassword)
                keyAlias = requireNotNull(releaseKeyAlias)
                keyPassword = requireNotNull(releaseKeyPassword)
            }
        }
    }
    buildTypes {
        /* La compilación de prueba se instala junto a la app de trabajo, con otro nombre y otros datos. */
        getByName("debug") {
            applicationIdSuffix = ".prueba"
            versionNameSuffix = "-prueba"
            manifestPlaceholders["appLabel"] = "Informes Prueba"
        }
        getByName("release") {
            isMinifyEnabled = false
            if (hasCompleteReleaseSigningValues) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
val copyMainWebApp by tasks.registering(Sync::class) {
    from(rootProject.file("www"))
    into(layout.buildDirectory.dir("generated/chiaplastAssets/www"))
}
android.sourceSets.getByName("main").assets.srcDir(layout.buildDirectory.dir("generated/chiaplastAssets"))
tasks.named("preBuild").configure { dependsOn(copyMainWebApp) }
/* La nube de trabajo solo va en la versión final: app/src/release/assets/www/js/nube-config.js ocupa el lugar del archivo de www/.
   Aquí se revisa lo que de verdad quedó en cada versión; si no es lo esperado, no se compila. */
val releaseCloud = file("src/release/assets/www/js/nube-config.js").readText()
val releaseCloudProject = requireNotNull(Regex("https://([a-z0-9]{20})\\.supabase\\.co").find(releaseCloud)) { "Falta la nube de la versión final." }.groupValues[1]
listOf("Debug" to false, "Release" to true).forEach { (variant, isFinal) ->
    tasks.matching { it.name == "merge${variant}Assets" }.configureEach {
        doLast {
            val merged = outputs.files.asFileTree.files.filter { it.path.replace('\\', '/').endsWith("/www/js/nube-config.js") }
            check(merged.isNotEmpty()) { "$name: no quedó nube-config.js." }
            if (isFinal) check(merged.all { it.readText() == releaseCloud }) { "$name: la versión final no lleva su nube." }
            else check(outputs.files.asFileTree.files.none { it.readText(Charsets.ISO_8859_1).contains(releaseCloudProject) }) { "$name: la versión de prueba lleva la nube de trabajo." }
        }
    }
}
tasks.matching { it.name == "packageRelease" || it.name == "bundleRelease" }.configureEach {
    doFirst {
        check(hasCompleteReleaseSigningValues) {
            "Release outputs must be signed. Configure ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD."
        }
    }
}
