package com.livestockmanager.app.manual.qa;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "QaAccess")
public final class QaAccessPlugin extends Plugin {
    private final QaAccessRuntime runtime;
    private final QaAccessRuntime.BrowserLauncher browser;

    public QaAccessPlugin() { this(QaAccessRuntime.getInstance(), null); }

    QaAccessPlugin(QaAccessRuntime runtime, QaAccessRuntime.BrowserLauncher browser) {
        this.runtime = runtime;
        this.browser = browser == null ? runtimeBrowser() : browser;
    }

    @Override public void load() { loadSession(); }
    @Override protected void handleOnResume() { super.handleOnResume(); loadSession(); }
    private void loadSession() { runtime.loadProvisionedSession(getContext().getNoBackupFilesDir()); }

    @PluginMethod public void estado(PluginCall call) {
        synchronized (runtime) {
            QaAccessFlow flow = runtime.flow();
            JSObject result = new JSObject();
            result.put("inicio", runtime.outcome().name().toLowerCase(java.util.Locale.ROOT));
            result.put("access", flow.accessState());
            result.put("sesionSoporte", flow.hasSupportSession());
            result.put("licencia", publicLicense(flow.licenseJson()));
            call.resolve(result);
        }
    }

    private static Object publicLicense(String json) {
        if (json == null) return JSONObject.NULL;
        try {
            JSONObject source = new JSONObject(json);
            JSObject license = new JSObject();
            license.put("activa", source.optBoolean("activa", false));
            Object expiration = source.opt("expira");
            license.put("expira", expiration instanceof String ? expiration : JSONObject.NULL);
            return license;
        } catch (org.json.JSONException e) { return JSONObject.NULL; }
    }

    @PluginMethod public void iniciar(PluginCall call) {
        runtime.begin(browser, result -> {
            switch (result) {
                case OPENED: call.resolve(); break;
                case BUSY: call.reject("Ya hay un inicio de acceso en curso", "QA_ACCESS_BUSY"); break;
                case CANCELLED: call.reject("El acceso fue cancelado", "QA_ACCESS_CANCELLED"); break;
                default: call.reject("No se pudo iniciar el acceso QA", "QA_ACCESS_TRANSPORT");
            }
        });
    }

    @PluginMethod public void pedir(PluginCall call) {
        String path = call.getString("ruta", "");
        String method = call.getString("metodo", "");
        if (!QaAccessFlow.isAllowedRequest(method, path)) { call.reject("Operación no permitida", "QA_ACCESS_REQUEST_NOT_ALLOWED"); return; }
        final JSONObject body;
        try { body = call.getObject("json"); }
        catch (Exception e) { call.reject("Solicitud JSON no válida", "QA_ACCESS_INVALID_REQUEST"); return; }
        runtime.request(method, path, body, (result, error) -> {
            if (error != QaSupportHttp.Error.NONE) { rejectTransport(call, error); return; }
            JSObject value = new JSObject();
            value.put("status", result.status);
            value.put("json", result.json == null ? JSONObject.NULL : result.json);
            call.resolve(value);
        });
    }

    @PluginMethod public void cerrar(PluginCall call) { runtime.close(); call.resolve(); }

    private QaAccessRuntime.BrowserLauncher runtimeBrowser() {
        return url -> {
            try {
                android.content.Intent browser = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
                browser.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(browser);
                return true;
            } catch (Exception e) { return false; }
        };
    }
    private static void rejectTransport(PluginCall call, QaSupportHttp.Error error) {
        String code;
        switch (error) {
            case CANCELLED: code = "QA_ACCESS_CANCELLED"; break;
            case SUPPORT_SESSION: call.reject("La sesión de Soporte no está vigente", "QA_SUPPORT_SESSION"); return;
            case ACCESS_REQUIRED: case REDIRECT_REJECTED: code = "QA_ACCESS_REQUIRED"; break;
            case TIMEOUT: code = "QA_ACCESS_TIMEOUT"; break;
            case REQUEST_NOT_ALLOWED: code = "QA_ACCESS_REQUEST_NOT_ALLOWED"; break;
            case PAYLOAD_TOO_LARGE: code = "QA_ACCESS_PAYLOAD_TOO_LARGE"; break;
            default: code = "QA_ACCESS_TRANSPORT";
        }
        call.reject("No se pudo completar la solicitud QA", code);
    }
}
