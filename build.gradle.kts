// SAOS YT als Android-App: WebView auf youtube.com/robots.txt mit app.js/app.css der Desktop-Kachel (Kopie in kachel/,
// nachziehen mit ./kachel-holen) plus Handy-Schicht (src/main/assets/phone). Downloads über NewPipe-Extractor statt yt-dlp.
// Bauen: ./apk-bauen  (signiert mit ~/.android/debug.keystore, damit Updates über die alte Version gehen)
plugins { id("com.android.application") version "9.5.2" }

android {
    namespace = "dev.saos.yt"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.saos.yt"
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }
    packaging { resources.excludes += setOf("META-INF/*.md", "META-INF/LICENSE*", "META-INF/NOTICE*") }
}

dependencies {
    implementation("com.github.TeamNewPipe:NewPipeExtractor:v0.27.1")
    implementation("androidx.webkit:webkit:1.15.0")
    implementation("com.google.android.gms:play-services-auth:21.4.0")   // Sync-Knopf: YouTube-Token (Konto.java)
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs_nio:2.1.5")
}

// app.js + app.css der Desktop-Kachel und JetBrains Mono (Fedora-Paket jetbrains-mono-fonts, *.otf ist im Repo
// ignoriert) landen beim Bauen in den Assets. Fehlt die Schrift, nimmt die App die System-Monoschrift.
abstract class KachelKopieren : DefaultTask() {
    @get:InputFiles abstract val dateien: ConfigurableFileCollection
    @get:OutputDirectory abstract val ziel: DirectoryProperty
    @TaskAction fun los() {
        val z = ziel.get().asFile
        z.deleteRecursively()
        dateien.files.filter { it.isFile }.forEach { f ->
            val unter = if (f.name.endsWith(".otf")) "fonts" else "yt-skin"
            f.copyTo(File(z, "$unter/${f.name}"), overwrite = true)
        }
    }
}
val kachel = tasks.register<KachelKopieren>("kachelKopieren") {
    dateien.from(layout.projectDirectory.file("kachel/app.js"), layout.projectDirectory.file("kachel/app.css"))
    dateien.from(listOf("Regular", "SemiBold", "Bold").map { "/usr/share/fonts/jetbrains-mono-fonts/JetBrainsMono-$it.otf" })
}
androidComponents {
    onVariants { v -> v.sources.assets?.addGeneratedSourceDirectory(kachel, KachelKopieren::ziel) }
}
