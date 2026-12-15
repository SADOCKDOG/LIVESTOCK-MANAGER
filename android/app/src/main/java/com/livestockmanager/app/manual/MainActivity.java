package com.livestockmanager.app.manual;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {
    private boolean qaVariant() { return getPackageName().endsWith(".soporteqa"); }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        if (qaVariant()) {
            // Guardar logs apagados incluso durante la carga/parseo de la config embebida.
            Logger.init(new CapConfig.Builder(this).setLoggingEnabled(false).create());
            config = CapConfig.loadDefault(this);
            if (config == null || config.isLoggingEnabled()) {
                throw new IllegalStateException("Configuración de logging QA no segura");
            }
            Logger.init(config);
            // El callback solo se admite en QaCallbackActivity; nunca llega a BridgeActivity.
            setIntent(new Intent(Intent.ACTION_MAIN).setClass(this, MainActivity.class));
            try {
                Class<?> pluginClass = Class.forName("com.livestockmanager.app.manual.qa.QaAccessPlugin");
                registerPlugin(pluginClass.asSubclass(Plugin.class));
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException("Puente QA no disponible", e);
            }
        }
        // Debe ir ANTES de super para que el tema se aplique correctamente
        SplashScreen.installSplashScreen(this);

        // Habilitar debugging del WebView ANTES de que Capacitor lo cree
        WebView.setWebContentsDebuggingEnabled(true);

        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        if (qaVariant()) {
            Intent sanitized = new Intent(Intent.ACTION_MAIN).setClass(this, MainActivity.class);
            setIntent(sanitized);
            super.onNewIntent(sanitized);
        } else {
            super.onNewIntent(intent);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (qaVariant()) notifyQaLifecycle("onHostResumed");
    }

    @Override
    public void onPause() {
        if (qaVariant()) notifyQaLifecycle("onHostPaused");
        super.onPause();
    }

    private void notifyQaLifecycle(String method) {
        try {
            Class<?> runtimeClass = Class.forName("com.livestockmanager.app.manual.qa.QaAccessRuntime");
            Object runtime = runtimeClass.getMethod("getInstance").invoke(null);
            runtimeClass.getMethod(method).invoke(runtime);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("No se puede sincronizar de forma segura el ciclo OAuth QA", e);
        }
    }
}
