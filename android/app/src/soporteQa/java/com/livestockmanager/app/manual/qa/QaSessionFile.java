package com.livestockmanager.app.manual.qa;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;

/**
 * Entrega de la sesión sintética del ensayo: un fichero de un solo uso en el
 * almacenamiento privado, que solo puede escribir ADB con run-as sobre este
 * paquete depurable. Nunca llega a JavaScript, a intents ni a los registros.
 */
final class QaSessionFile {
    static final String NAME = "soporte-qa-sesion.jwt";
    private static final int MAX_BYTES = 8192;
    private QaSessionFile() { }

    /** Devuelve el JWT y borra el fichero en cualquier caso; null si falta o no es válido. */
    static String consume(File directory) {
        if (directory == null) return null;
        File file = new File(directory, NAME);
        if (!file.isFile()) return null;
        try {
            if (file.length() > MAX_BYTES) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (FileInputStream in = new FileInputStream(file)) {
                byte[] buffer = new byte[1024]; int count;
                while ((count = in.read(buffer)) != -1 && out.size() <= MAX_BYTES) out.write(buffer, 0, count);
            }
            String value = out.toString(StandardCharsets.UTF_8.name()).trim();
            return value.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+") ? value : null;
        } catch (Exception ignored) { return null; }
        finally { if (!file.delete()) file.deleteOnExit(); }
    }
}
