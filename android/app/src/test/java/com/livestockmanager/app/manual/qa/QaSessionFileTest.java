package com.livestockmanager.app.manual.qa;

import static org.junit.Assert.*;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class QaSessionFileTest {
    @Rule public final TemporaryFolder folder = new TemporaryFolder();

    private File write(String value) throws Exception {
        File file = new File(folder.getRoot(), QaSessionFile.NAME);
        Files.write(file.toPath(), value.getBytes(StandardCharsets.UTF_8));
        return file;
    }

    @Test public void consumeUnaSolaVezYBorraElFichero() throws Exception {
        File file = write("cabecera.carga.firma\n");
        assertEquals("cabecera.carga.firma", QaSessionFile.consume(folder.getRoot()));
        assertFalse(file.exists());
        assertNull(QaSessionFile.consume(folder.getRoot()));
    }

    @Test public void borraTambienLoQueNoEsUnaSesion() throws Exception {
        for (String value : new String[] { "", "no-es-jwt", "a.b.c\r\nX-Otra: 1", new String(new char[9000]).replace('\0', 'a') }) {
            File file = write(value);
            assertNull(QaSessionFile.consume(folder.getRoot()));
            assertFalse(file.exists());
        }
        assertNull(QaSessionFile.consume(null));
    }

    @Test public void laSesionEntregadaNoPublicaLicenciaHastaQueElWorkerLaConfirme() {
        QaAccessFlow flow = new QaAccessFlow(() -> 1L);
        flow.provisionSupportToken("cabecera.carga.firma");
        assertTrue(flow.hasSupportSession());
        assertNull(flow.licenseJson());
        flow.close();
        assertFalse(flow.hasSupportSession());
    }
}
