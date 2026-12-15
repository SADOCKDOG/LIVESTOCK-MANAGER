package com.livestockmanager.app.manual.qa;

import static org.junit.Assert.*;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Test;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public class QaSupportHttpTest {
    @After public void resetFactory() { QaSupportHttp.resetConnectionFactoryForTest(); }

    @Test public void classifiesParsedAccessAndSupportErrorsWithoutUsingStatusAlone() throws Exception {
        assertEquals(QaSupportHttp.Error.SUPPORT_SESSION,
                QaSupportHttp.classify(401, "application/json", new JSONObject().put("error", "Falta el token de sesion"), null, true).error);
        assertEquals(QaSupportHttp.Error.ACCESS_REQUIRED,
                QaSupportHttp.classify(401, "application/json", new JSONObject().put("codigo", "ACCESS_QA_REQUERIDO"), null, true).error);
        assertEquals(QaSupportHttp.Error.ACCESS_REQUIRED,
                QaSupportHttp.classify(401, "text/html", null, "Bearer realm=\"qa\", resource_metadata=\"" + QaAccessFlow.RESOURCE_METADATA + "\"", true).error);
        assertEquals(QaSupportHttp.Error.NONE,
                QaSupportHttp.classify(403, "application/json", new JSONObject().put("codigo", "LICENCIA_CADUCADA"), null, true).error);
        assertEquals(QaSupportHttp.Error.NONE,
                QaSupportHttp.classify(403, "application/json", new JSONObject().put("error", "Ese borrador no es tuyo"), null, true).error);
        assertEquals(QaSupportHttp.Error.ACCESS_REQUIRED,
                QaSupportHttp.classify(403, "text/html", null, null, true).error);
    }

    @Test public void discoversCloudflareMetadataFromPinned401ChallengeFixture() throws Exception {
        FakeConnection challenge = new FakeConnection(new URL(QaAccessFlow.API + "/"), 401)
                .header("WWW-Authenticate", "Bearer realm=\"qa\", resource_metadata=\"" + QaAccessFlow.RESOURCE_METADATA + "\"");
        FakeConnection metadata = new FakeConnection(new URL(QaAccessFlow.RESOURCE_METADATA), 200)
                .header("Content-Type", "application/json")
                .body(new JSONObject().put("resource", QaAccessFlow.API)
                        .put("authorization_servers", new JSONArray().put(QaAccessFlow.ISSUER)).toString());
        AtomicInteger opens = new AtomicInteger();
        QaSupportHttp.setConnectionFactoryForTest(url -> opens.getAndIncrement() == 0 ? challenge : metadata);
        JSONObject result = QaSupportHttp.discoverResourceMetadata();
        assertEquals(QaAccessFlow.API, result.getString("resource"));
        assertEquals(2, opens.get());
        assertFalse(challenge.getInstanceFollowRedirects());
        assertFalse(metadata.getInstanceFollowRedirects());
    }

    @Test public void rejectsARealTransportRedirectWithoutFollowingIt() throws Exception {
        FakeConnection redirect = new FakeConnection(new URL(QaAccessFlow.API + "/auth/me"), 302)
                .header("Location", "https://login.example.invalid/");
        AtomicInteger opens = new AtomicInteger();
        QaSupportHttp.setConnectionFactoryForTest(url -> { opens.incrementAndGet(); return redirect; });
        QaSupportHttp.Result result = QaSupportHttp.request("GET", "/auth/me", null, "synthetic-access", null);
        assertEquals(QaSupportHttp.Error.REDIRECT_REJECTED, result.error);
        assertEquals(1, opens.get());
        assertFalse(redirect.getInstanceFollowRedirects());
    }

    @Test public void doesNotRetryAmbiguousTimedOutPost() throws Exception {
        FakeConnection timeout = new FakeConnection(new URL(QaAccessFlow.API + "/tickets"), 200).timeoutOnResponse();
        AtomicInteger opens = new AtomicInteger();
        QaSupportHttp.setConnectionFactoryForTest(url -> { opens.incrementAndGet(); return timeout; });
        try {
            QaSupportHttp.request("POST", "/tickets", new JSONObject().put("texto", "sintetico"), "synthetic-access", "synthetic-support");
            fail("Expected transport timeout");
        } catch (QaSupportHttp.TransportException e) {
            assertEquals(QaSupportHttp.Error.TIMEOUT, e.error);
        }
        assertEquals(1, opens.get());
        assertEquals(1, timeout.responseCalls.get());
    }

    @Test public void refusesMissingAccessBeforeOpeningAnyConnection() throws Exception {
        AtomicInteger opens = new AtomicInteger();
        QaSupportHttp.setConnectionFactoryForTest(url -> { opens.incrementAndGet(); throw new AssertionError("must not open"); });
        try {
            QaSupportHttp.request("GET", "/auth/me", null, null, null);
            fail("Expected missing Access token rejection");
        } catch (QaSupportHttp.TransportException e) {
            assertEquals(QaSupportHttp.Error.ACCESS_REQUIRED, e.error);
        }
        assertEquals(0, opens.get());
    }

    private static JSONObject threadOf(int replies, int units) throws Exception {
        char[] text = new char[units];
        java.util.Arrays.fill(text, '\u20ac'); // Tres bytes UTF-8 por unidad: el peor caso de texto normal.
        JSONArray list = new JSONArray();
        for (int i = 0; i < replies; i++) list.put(new JSONObject().put("autor", "equipo").put("texto", new String(text)));
        return new JSONObject().put("respuestas", list);
    }

    @Test public void readsTheLargestThreadTheWorkerCanReturn() throws Exception {
        // El Worker conserva 50 respuestas de hasta 4000 unidades UTF-16.
        String body = threadOf(50, 4000).toString();
        assertTrue(body.getBytes(StandardCharsets.UTF_8).length > 600_000);
        QaSupportHttp.setConnectionFactoryForTest(url -> new FakeConnection(url, 200).header("Content-Type", "application/json").body(body));
        QaSupportHttp.Result result = QaSupportHttp.request("GET", "/tickets/5a4b6a70-8f59-42c1-8808-d66ba4940c81", null, "synthetic-access", "synthetic-support");
        assertEquals(50, result.json.getJSONArray("respuestas").length());
        assertEquals(4000, result.json.getJSONArray("respuestas").getJSONObject(49).getString("texto").length());
    }

    @Test public void stillBoundsResponsesAndKeepsTheSmallerRequestLimit() throws Exception {
        String huge = threadOf(200, 4000).toString();
        QaSupportHttp.setConnectionFactoryForTest(url -> new FakeConnection(url, 200).header("Content-Type", "application/json").body(huge));
        try {
            QaSupportHttp.request("GET", "/tickets", null, "synthetic-access", null);
            fail("Expected response limit");
        } catch (QaSupportHttp.TransportException e) { assertEquals(QaSupportHttp.Error.PAYLOAD_TOO_LARGE, e.error); }
        try {
            QaSupportHttp.request("POST", "/tickets", threadOf(6, 4000), "synthetic-access", null);
            fail("Expected request limit");
        } catch (QaSupportHttp.TransportException e) { assertEquals(QaSupportHttp.Error.PAYLOAD_TOO_LARGE, e.error); }
    }

    static final class FakeConnection extends HttpURLConnection {
        final Map<String, String> headers = new HashMap<>();
        final AtomicInteger responseCalls = new AtomicInteger();
        byte[] body = new byte[0];
        boolean timeout;
        final ByteArrayOutputStream requestBody = new ByteArrayOutputStream();
        FakeConnection(URL url, int status) { super(url); this.responseCode = status; }
        FakeConnection header(String name, String value) { headers.put(name.toLowerCase(), value); return this; }
        FakeConnection body(String value) { body = value.getBytes(StandardCharsets.UTF_8); return this; }
        FakeConnection timeoutOnResponse() { timeout = true; return this; }
        @Override public int getResponseCode() throws IOException {
            responseCalls.incrementAndGet();
            if (timeout) throw new SocketTimeoutException("synthetic timeout");
            return responseCode;
        }
        @Override public String getHeaderField(String name) { return headers.get(name.toLowerCase()); }
        @Override public String getContentType() { return getHeaderField("content-type"); }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(body); }
        @Override public InputStream getErrorStream() { return new ByteArrayInputStream(body); }
        @Override public OutputStream getOutputStream() { return requestBody; }
        @Override public void disconnect() { }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() { }
    }
}
