package com.livestockmanager.app.manual.qa.host;

import static org.junit.Assert.assertNotNull;

import com.livestockmanager.app.manual.qa.QaAccessRuntimeTest;
import org.junit.Test;

public class QaAccessHostReflectionTest {
    @Test public void invocaLaEntradaDeLifecycleDesdeOtroPaqueteSinForzarAcceso() throws Exception {
        try (AutoCloseable fixture = QaAccessRuntimeTest.installReflectionFixture()) {
            // Igual que el host Android: sin setAccessible y sin importar el tipo del runtime.
            Class<?> entry = Class.forName("com.livestockmanager.app.manual.qa.QaAccessRuntime");
            Object runtime = entry.getMethod("getInstance").invoke(null);
            assertNotNull(runtime);
            entry.getMethod("onHostResumed").invoke(runtime);
            entry.getMethod("onHostPaused").invoke(runtime);
            entry.getMethod("onHostResumed").invoke(runtime);
        }
    }
}
