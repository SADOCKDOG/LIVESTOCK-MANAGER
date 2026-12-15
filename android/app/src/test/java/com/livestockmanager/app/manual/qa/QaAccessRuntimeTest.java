package com.livestockmanager.app.manual.qa;

import static org.junit.Assert.*;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.net.URI;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

public class QaAccessRuntimeTest {
    @Before public void blockRealHttp() { blockHttp(); }
    @After public void cleanup() { QaSupportHttp.resetConnectionFactoryForTest(); }

    private static void blockHttp() {
        QaSupportHttp.setConnectionFactoryForTest(url -> { throw new AssertionError("HTTP real prohibido en pruebas del runtime"); });
    }

    public static AutoCloseable installReflectionFixture() {
        blockHttp();
        QaAccessRuntime.setInstanceForTest(new Fixture().runtime);
        return () -> {
            QaAccessRuntime.setInstanceForTest(null);
            QaSupportHttp.resetConnectionFactoryForTest();
        };
    }

    @Test public void challengeFilterUsesCalculatedPkceChallengeNotVerifier() throws Exception {
        byte invalid = 0;
        for (int i = 0; i < 192; i++) {
            byte[] bytes = new byte[64];
            java.util.Arrays.fill(bytes, (byte) i);
            if (!Character.isLetterOrDigit(QaAccessFlow.pkceChallenge(QaBase64Url.encode(bytes)).charAt(0))) { invalid = (byte) i; break; }
        }
        assertNotEquals(0, invalid);
        final byte first = invalid;
        int[] draws = {0};
        SecureRandom random = new SecureRandom() {
            @Override public void nextBytes(byte[] bytes) {
                assertTrue(draws[0] < 2);
                java.util.Arrays.fill(bytes, draws[0]++ == 0 ? first : (byte) 0);
            }
        };
        String selected = QaAccessFlow.randomChallengeVerifier(random);
        assertEquals(2, draws[0]);
        assertTrue(Character.isLetterOrDigit(QaAccessFlow.pkceChallenge(selected).charAt(0)));
    }

    @Test public void reservaAntesDeEncolarYUnicamenteResuelveTrasAbrir() {
        Fixture f = new Fixture();
        Call first = f.start();
        f.onOpen = () -> assertEquals(0, first.deliveries);
        f.start().rejected("QA_ACCESS_BUSY");
        assertEquals(1, f.queue.tasks.size());
        assertEquals(0, first.deliveries);
        f.queue.next();
        first.resolved();
        assertEquals(1, f.urls.size());
    }

    @Test public void cerrarConInicioEncoladoNoAbreNiDescubreYRechazaUnaSolaVez() {
        Fixture f = new Fixture();
        Call first = f.start();
        f.close();
        first.rejected("QA_ACCESS_CANCELLED");
        Call next = f.start();
        f.queue.next();
        assertEquals(0, f.transport.discoveries);
        assertTrue(f.urls.isEmpty());
        first.rejected("QA_ACCESS_CANCELLED");
        f.queue.next();
        next.resolved();
    }

    @Test public void cerrarDuranteRegistroImpideAperturaYNoAfectaNuevoIntento() {
        Fixture f = new Fixture();
        Call first = f.start();
        f.transport.onRegister = () -> {
            f.close();
            f.transport.onRegister = () -> {};
            f.start();
        };
        f.queue.next();
        first.rejected("QA_ACCESS_CANCELLED");
        assertTrue(f.urls.isEmpty());
        f.queue.next();
        assertEquals(1, f.urls.size());
    }

    @Test public void aperturaEnCursoSeLinealizaAntesDelCierreConcurrente() throws Exception {
        Fixture f = new Fixture();
        Call start = f.start();
        java.util.concurrent.CountDownLatch opening = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch release = new java.util.concurrent.CountDownLatch(1);
        f.onOpen = () -> {
            opening.countDown();
            try { assertTrue(release.await(5, java.util.concurrent.TimeUnit.SECONDS)); }
            catch (InterruptedException e) { throw new AssertionError(e); }
        };
        java.util.concurrent.FutureTask<Void> job = new java.util.concurrent.FutureTask<>(f.queue::next, null);
        Thread opener = new Thread(job);
        java.util.concurrent.FutureTask<Void> closing = new java.util.concurrent.FutureTask<>(f::close, null);
        Thread closer = new Thread(closing);
        opener.setDaemon(true);
        closer.setDaemon(true);
        opener.start();
        try {
            assertTrue(opening.await(5, java.util.concurrent.TimeUnit.SECONDS));
            closer.start();
            long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(3);
            while (closer.getState() != Thread.State.BLOCKED && !closing.isDone() && System.nanoTime() < deadline) Thread.yield();
            assertEquals("Cerrar no puede adelantarse a la apertura ya en curso", Thread.State.BLOCKED, closer.getState());
        } finally { release.countDown(); }
        job.get(5, java.util.concurrent.TimeUnit.SECONDS);
        closing.get(5, java.util.concurrent.TimeUnit.SECONDS);
        start.resolved();
        assertEquals("ausente", f.state().getString("access"));
    }

    @Test public void rechazaAperturaFallidaYPermiteReintentar() {
        Fixture f = new Fixture();
        f.opens = false;
        Call failed = f.start();
        assertEquals(0, failed.deliveries);
        f.queue.next();
        failed.rejected("QA_ACCESS_TRANSPORT");
        f.opens = true;
        f.open();
    }

    @Test public void rechazaUnaSolaVezSiElEjecutorNoAdmiteElInicio() {
        Fixture f = new Fixture();
        f.queue.reject = true;
        f.start().rejected("QA_ACCESS_TRANSPORT");
        f.queue.reject = false;
        f.open();
    }

    @Test public void resumeSinSalidaNoCancelaPeroVolverSinCallbackLiberaElIntento() {
        Fixture f = new Fixture();
        f.open();
        String abandoned = f.callback();
        f.runtime.onHostResumed();
        f.start().rejected("QA_ACCESS_BUSY");
        f.runtime.onHostPaused();
        f.runtime.onHostResumed();
        f.open();
        f.runtime.acceptCallback(abandoned);
        f.queue.drain();
        assertEquals(0, f.transport.exchanges);
    }

    @Test public void ttlAntesDeAbrirLiberaLaReservaYNoIniciaRed() {
        Fixture f = new Fixture();
        Call old = f.start();
        f.expire();
        Call next = f.start();
        old.rejected("QA_ACCESS_CANCELLED");
        f.queue.next();
        assertEquals(0, f.transport.discoveries);
        f.queue.next();
        next.resolved();
    }

    @Test public void ttlMientrasEsperaLiberaElIntentoYRechazaElCallbackViejo() {
        Fixture f = new Fixture();
        f.open();
        String old = f.callback();
        f.expire();
        f.open();
        f.runtime.acceptCallback(old);
        f.queue.drain();
        assertEquals(0, f.transport.exchanges);
    }

    @Test public void aceptaCallbackAntesDeEncolarYResumeNoCancelaNiDuplicaElCanje() {
        Fixture f = new Fixture();
        f.open();
        f.runtime.onHostPaused();
        String uri = f.callback();
        f.runtime.acceptCallback(uri);
        f.runtime.onHostResumed();
        f.runtime.acceptCallback(uri);
        assertEquals(1, f.queue.tasks.size());
        f.start().rejected("QA_ACCESS_BUSY");
        f.queue.drain();
        assertEquals(1, f.transport.exchanges);
        assertEquals("activa", f.state().getString("access"));
    }

    @Test public void cerrarDespuesDeAceptarCallbackPeroAntesDelCanjeNoEnviaCodigo() {
        Fixture f = new Fixture();
        f.open();
        f.runtime.acceptCallback(f.callback());
        f.close();
        f.queue.drain();
        assertEquals(0, f.transport.exchanges);
        assertEquals("ausente", f.state().getString("access"));
    }

    @Test public void cerrarDuranteElCanjeInvalidaPublicacionSinBorrarNuevoIntento() {
        Fixture f = new Fixture();
        f.open();
        Call[] next = {null};
        f.transport.onExchange = () -> { f.close(); next[0] = f.start(); };
        f.runtime.acceptCallback(f.callback());
        f.queue.next();
        assertEquals(1, f.transport.exchanges);
        assertEquals("ausente", f.state().getString("access"));
        f.queue.next();
        next[0].resolved();
    }

    @Test public void ttlDuranteElCanjeInvalidaLaPublicacionTardia() {
        Fixture f = new Fixture();
        f.open();
        f.transport.onExchange = f::expire;
        f.runtime.acceptCallback(f.callback());
        f.queue.next();
        assertEquals(1, f.transport.exchanges);
        assertEquals("ausente", f.state().getString("access"));
        f.open();
    }

    @Test public void licenciaYExpiraSeSerializanComoNullExplicito() throws Exception {
        Fixture f = new Fixture();
        explicitNull(f.state(), "licencia");
        f.login();
        f.transport.reply = new QaSupportHttp.Result(200, new JSONObject("{\"licencia\":{\"activa\":true,\"expira\":null}}"), QaSupportHttp.Error.NONE);
        Call call = f.request("/auth/me");
        f.queue.next();
        call.resolved();
        JSONObject license = new JSONObject(f.state().toString()).getJSONObject("licencia");
        assertTrue(license.getBoolean("activa"));
        explicitNull(license, "expira");
    }

    @Test public void respuestaSinCuerpoSeSerializaConJsonNullExplicito() throws Exception {
        Fixture f = new Fixture();
        f.login();
        Call call = f.request("/tickets");
        f.queue.next();
        call.resolved();
        assertEquals(204, new JSONObject(call.value.toString()).getInt("status"));
        explicitNull(call.value, "json");
    }

    @Test public void noEnviaSolicitudQuePerdioLaGeneracionEnCola() {
        Fixture f = new Fixture();
        f.login();
        Call call = f.request("/tickets");
        f.close();
        f.queue.next();
        call.rejected("QA_ACCESS_CANCELLED");
        assertEquals(0, f.transport.requests);
    }

    @Test public void authMeTardioNoResuelveNiRepueblaLicenciaTrasCerrar() throws Exception {
        Fixture f = new Fixture();
        f.login();
        f.transport.reply = new QaSupportHttp.Result(200, new JSONObject("{\"licencia\":{\"activa\":true}}"), QaSupportHttp.Error.NONE);
        f.transport.onRequest = f::close;
        Call call = f.request("/auth/me");
        f.queue.next();
        call.rejected("QA_ACCESS_CANCELLED");
        explicitNull(f.state(), "licencia");
        assertFalse(new JSONObject(f.state().toString()).getBoolean("sesionSoporte"));
    }

    @Test public void falloDeSoporteTardioNoBorraOtraSesion() throws Exception {
        Fixture f = new Fixture();
        f.login();
        f.transport.reply = new QaSupportHttp.Result(401, null, QaSupportHttp.Error.SUPPORT_SESSION);
        f.transport.onRequest = () -> {
            f.close();
            f.runtime.flow().setSupportSessionForTest("sesion-sintetica-nueva", "{\"activa\":true}");
        };
        Call call = f.request("/tickets");
        f.queue.next();
        call.rejected("QA_ACCESS_CANCELLED");
        assertTrue(new JSONObject(f.state().toString()).getBoolean("sesionSoporte"));
    }

    @Test public void excepcionTardiaNoPropagaErrorDeUnaGeneracionVieja() {
        Fixture f = new Fixture();
        f.login();
        f.transport.requestError = QaSupportHttp.Error.TIMEOUT;
        f.transport.onRequest = f::close;
        Call call = f.request("/tickets");
        f.queue.next();
        call.rejected("QA_ACCESS_CANCELLED");
    }

    @Test public void publicaElResultadoTerminalDelInicio() {
        Fixture f = new Fixture();
        assertEquals("ninguno", f.outcome());
        f.start();
        assertEquals("en_curso", f.outcome());
        f.queue.next();
        f.runtime.acceptCallback(f.callback());
        assertEquals("en_curso", f.outcome());
        f.queue.drain();
        assertEquals("completado", f.outcome());
        f.close();
        assertEquals("ninguno", f.outcome());
    }

    @Test public void unCanjeRechazadoTerminaComoFallidoYPermiteReintentar() {
        Fixture f = new Fixture();
        f.open();
        f.transport.onExchange = () -> { throw new IllegalStateException("canje sintético rechazado"); };
        f.runtime.acceptCallback(f.callback());
        f.queue.drain();
        assertEquals("fallido", f.outcome());
        assertEquals("ausente", f.state().optString("access"));
        f.transport.onExchange = () -> {};
        f.login();
        assertEquals("completado", f.outcome());
    }

    @Test public void distingueCancelacionCaducidadYFalloDeApertura() {
        Fixture f = new Fixture();
        f.open();
        f.runtime.onHostPaused();
        f.runtime.onHostResumed();
        assertEquals("cancelado", f.outcome());
        f.open();
        f.expire();
        assertEquals("caducado", f.outcome());
        f.opens = false;
        f.start();
        f.queue.next();
        assertEquals("fallido", f.outcome());
    }

    @Test public void unaRespuestaDeLaSesionAnteriorNoTocaLaRecienEntregada() throws Exception {
        for (QaSupportHttp.Result late : new QaSupportHttp.Result[] {
                new QaSupportHttp.Result(401, null, QaSupportHttp.Error.SUPPORT_SESSION),
                new QaSupportHttp.Result(200, new JSONObject("{\"licencia\":{\"activa\":true}}"), QaSupportHttp.Error.NONE) }) {
            Fixture f = new Fixture();
            f.login();
            f.runtime.flow().provisionSupportToken("a.b.vieja");
            f.transport.reply = late;
            f.transport.onRequest = () -> f.runtime.flow().provisionSupportToken("a.b.nueva");
            Call call = f.request("/auth/me");
            f.queue.next();
            call.rejected("QA_ACCESS_CANCELLED");
            assertEquals("a.b.nueva", f.runtime.flow().supportToken());
            assertTrue(f.runtime.flow().hasSupportSession());
            explicitNull(f.state(), "licencia");
        }
    }

    private static void explicitNull(JSONObject value, String key) throws Exception {
        JSONObject serialized = new JSONObject(value.toString());
        assertTrue(serialized.has(key));
        assertSame(JSONObject.NULL, serialized.get(key));
    }

    private static final class Fixture {
        final ManualQueue queue = new ManualQueue();
        final FakeTransport transport = new FakeTransport();
        final List<String> urls = new ArrayList<>();
        long now = 1_000;
        Runnable onOpen = () -> {};
        boolean opens = true;
        final QaAccessRuntime runtime = new QaAccessRuntime(new QaAccessFlow(() -> now), new SecureRandom(), queue, transport);
        final QaAccessPlugin plugin = new QaAccessPlugin(runtime, url -> { onOpen.run(); urls.add(url); return opens; });
        Fixture() { runtime.onHostResumed(); }
        void expire() { now += QaAccessFlow.TRANSACTION_TTL_MS; }
        Call start() { Call call = new Call("iniciar", new JSObject()); plugin.iniciar(call); return call; }
        void open() { Call call = start(); queue.next(); call.resolved(); }
        void login() { open(); runtime.acceptCallback(callback()); queue.drain(); assertEquals("activa", state().getString("access")); }
        void close() { Call call = new Call("cerrar", new JSObject()); plugin.cerrar(call); call.resolved(); }
        JSObject state() { Call call = new Call("estado", new JSObject()); plugin.estado(call); call.resolved(); return call.value; }
        String outcome() { return state().optString("inicio"); }
        Call request(String path) {
            Call call = new Call("pedir", new JSObject().put("ruta", path).put("metodo", "GET"));
            plugin.pedir(call);
            return call;
        }
        String callback() {
            String query = URI.create(urls.get(urls.size() - 1)).getRawQuery();
            for (String part : query.split("&")) {
                if (part.startsWith("state=")) return QaAccessFlow.CALLBACK + "?code=codigo-sintetico&" + part;
            }
            throw new AssertionError("Falta state en la autorización");
        }
    }

    private static final class Call extends PluginCall {
        int deliveries;
        JSObject value;
        String error;
        Call(String method, JSObject data) { super(null, "QaAccess", "sintetico", method, data); }
        @Override public void resolve() { deliveries++; }
        @Override public void resolve(JSObject data) { deliveries++; value = data; }
        @Override public void reject(String message, String code) { deliveries++; error = code; }
        void resolved() { assertEquals(1, deliveries); assertNull(error); }
        void rejected(String code) { assertEquals(1, deliveries); assertEquals(code, error); assertNull(value); }
    }

    private static final class ManualQueue implements Executor {
        final ArrayDeque<Runnable> tasks = new ArrayDeque<>();
        boolean reject;
        @Override public void execute(Runnable task) {
            if (reject) throw new RejectedExecutionException();
            tasks.add(task);
        }
        void next() { tasks.remove().run(); }
        void drain() { while (!tasks.isEmpty()) next(); }
    }

    private static final class FakeTransport implements QaOAuthTransport {
        int discoveries;
        int exchanges;
        int requests;
        Runnable onRegister = () -> {};
        Runnable onExchange = () -> {};
        Runnable onRequest = () -> {};
        QaSupportHttp.Result reply = new QaSupportHttp.Result(204, null, QaSupportHttp.Error.NONE);
        QaSupportHttp.Error requestError;

        @Override public JSONObject discover() {
            discoveries++;
            return new JSObject().put("resource", QaAccessFlow.API)
                    .put("authorization_servers", new JSONArray().put(QaAccessFlow.ISSUER));
        }
        @Override public JSONObject issuer() {
            return new JSObject().put("issuer", QaAccessFlow.ISSUER)
                    .put("authorization_endpoint", QaAccessFlow.ISSUER + "/autorizar")
                    .put("token_endpoint", QaAccessFlow.ISSUER + "/canjear")
                    .put("registration_endpoint", QaAccessFlow.ISSUER + "/registrar")
                    .put("grant_types_supported", new JSONArray().put("authorization_code"))
                    .put("response_types_supported", new JSONArray().put("code"))
                    .put("token_endpoint_auth_methods_supported", new JSONArray().put("none"))
                    .put("code_challenge_methods_supported", new JSONArray().put("S256"));
        }
        @Override public JSONObject register(String endpoint, JSONObject body) {
            assertEquals(QaAccessFlow.ISSUER + "/registrar", endpoint);
            assertEquals("none", body.optString("token_endpoint_auth_method"));
            assertEquals(QaAccessFlow.API, body.optString("resource"));
            onRegister.run();
            return new JSObject().put("client_id", "cliente-sintetico").put("redirect_uris", new JSONArray().put(QaAccessFlow.CALLBACK));
        }
        @Override public JSONObject exchange(String endpoint, String form) {
            assertEquals(QaAccessFlow.ISSUER + "/canjear", endpoint);
            assertTrue(form.contains("&code=codigo-sintetico&"));
            assertTrue(form.contains("&code_verifier="));
            exchanges++;
            onExchange.run();
            return new JSObject().put("access_token", "access-sintetico").put("token_type", "Bearer").put("expires_in", 3600);
        }
        @Override public QaSupportHttp.Result request(String method, String path, JSONObject body, String access, String support)
                throws QaSupportHttp.TransportException {
            assertEquals("access-sintetico", access);
            requests++;
            onRequest.run();
            if (requestError != null) throw new QaSupportHttp.TransportException(requestError);
            return reply;
        }
    }
}
