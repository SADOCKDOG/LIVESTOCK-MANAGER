package com.livestockmanager.app.manual.qa;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Activity reducida: consume el callback sin crear WebView ni tocar BridgeActivity. */
public final class QaCallbackActivity extends Activity {
    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dispatch(getIntent());
        finish();
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        dispatch(intent);
        finish();
    }
    private void dispatch(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        String value = intent.getData().toString();
        QaAccessRuntime.getInstance().acceptCallback(value);
        // No se copia el Intent al launcher: una URL externa no debe activar el flujo.
        // La MainActivity existente puede permanecer detrás de esta Activity no-history.
        setIntent(new Intent(Intent.ACTION_MAIN));
    }
}
