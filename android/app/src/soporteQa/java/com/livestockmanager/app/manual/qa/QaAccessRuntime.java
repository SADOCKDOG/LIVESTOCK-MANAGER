package com.livestockmanager.app.manual.qa;

import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.SecureRandom;
import java.util.Objects;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

/** Entrada QA de lifecycle y dueño de la transacción viva del proceso. */
public final class QaAccessRuntime {
    enum StartResult { OPENED, BUSY, CANCELLED, FAILED }
    /** Resultado del último inicio; es lo único del canje que se publica a la interfaz. */
    enum Outcome { NINGUNO, EN_CURSO, COMPLETADO, FALLIDO, CANCELADO, CADUCADO }
    interface BrowserLauncher { boolean open(String url); }
    interface StartCallback { void result(StartResult result); }
    interface RequestCallback { void result(QaSupportHttp.Result result, QaSupportHttp.Error error); }

    private static final class Session {
        final long generation;
        final String verifier;
        StartCallback pendingStart;
        boolean browserOpened;
        boolean hostPausedAfterOpen;

        Session(long generation, String verifier, StartCallback pendingStart) {
            this.generation = generation;
            this.verifier = verifier;
            this.pendingStart = pendingStart;
        }
    }

    private static QaAccessRuntime instance;
    private final QaAccessFlow flow;
    private final Executor io;
    private final SecureRandom random;
    private final QaOAuthTransport transport;
    private Session session;
    private Outcome outcome = Outcome.NINGUNO;

    private QaAccessRuntime() {
        this(new QaAccessFlow(SystemClock::elapsedRealtime), new SecureRandom(),
                Executors.newSingleThreadExecutor(), QaOAuthTransport.system());
    }

    QaAccessRuntime(QaAccessFlow flow, SecureRandom random, Executor io, QaOAuthTransport transport) {
        this.flow = flow;
        this.random = random;
        this.io = io;
        this.transport = Objects.requireNonNull(transport);
    }

    public static synchronized QaAccessRuntime getInstance() {
        if (instance == null) instance = new QaAccessRuntime();
        return instance;
    }

    static synchronized void setInstanceForTest(QaAccessRuntime value) { instance = value; }
    QaAccessFlow flow() { return flow; }

    void loadProvisionedSession(java.io.File directory) {
        String token = QaSessionFile.consume(directory);
        // Mismo monitor que finishRequest: la sesión no cambia entre comprobarla y publicarla.
        if (token != null) synchronized (this) { flow.provisionSupportToken(token); }
    }

    synchronized Outcome outcome() {
        discardExpiredAttempt();
        return outcome;
    }

    public synchronized void onHostPaused() {
        discardExpiredAttempt();
        if (session != null && session.browserOpened) session.hostPausedAfterOpen = true;
    }

    public synchronized void onHostResumed() {
        discardExpiredAttempt();
        // Volver cancela únicamente una espera sin callback consumido, nunca EXCHANGING.
        if (session != null && session.hostPausedAfterOpen && flow.cancelAbandonedBrowser()) {
            session = null;
            outcome = Outcome.CANCELADO;
        }
    }

    void begin(BrowserLauncher launcher, StartCallback callback) {
        final Session attempt;
        synchronized (this) {
            discardExpiredAttempt();
            if (session != null) { callback.result(StartResult.BUSY); return; }
            String verifier;
            try { verifier = QaAccessFlow.randomChallengeVerifier(random); }
            catch (Exception e) { callback.result(StartResult.FAILED); return; }
            long generation = flow.beginTransaction(verifier);
            if (generation < 0) { callback.result(StartResult.BUSY); return; }
            attempt = new Session(generation, verifier, callback);
            session = attempt;
            outcome = Outcome.EN_CURSO;
        }
        try { io.execute(() -> startOAuth(attempt, launcher)); }
        catch (RejectedExecutionException e) { failStart(attempt); }
    }

    void acceptCallback(String url) {
        final QaAccessFlow.Callback callback;
        synchronized (this) {
            discardExpiredAttempt();
            if (session == null || !session.browserOpened) return;
            // Consumir antes de encolar: MainActivity puede volver antes de que arranque el canje.
            callback = flow.consumeCallback(url);
            if (callback == null) return;
        }
        try { io.execute(() -> exchange(callback)); }
        catch (RejectedExecutionException e) { finishExchange(callback, null, 0); }
    }

    synchronized void close() {
        Session abandoned = session;
        session = null;
        flow.close();
        outcome = Outcome.NINGUNO;
        if (abandoned != null) settleStart(abandoned, StartResult.CANCELLED);
    }

    // El monitor del runtime ordena cierre, apertura, lifecycle y entregas al puente.
    // Las llamadas de red no se ejecutan bajo ese monitor.
    private void discardExpiredAttempt() {
        if (session != null && !flow.isCurrent(session.generation)) {
            Session expired = session;
            session = null;
            outcome = Outcome.CADUCADO;
            settleStart(expired, StartResult.CANCELLED);
        }
    }

    private synchronized boolean current(Session attempt) {
        discardExpiredAttempt();
        return session == attempt;
    }

    private static void settleStart(Session attempt, StartResult result) {
        StartCallback callback = attempt.pendingStart;
        attempt.pendingStart = null;
        if (callback != null) callback.result(result);
    }

    private synchronized void failStart(Session attempt) {
        if (!current(attempt)) return;
        flow.fail(attempt.generation);
        session = null;
        outcome = Outcome.FALLIDO;
        settleStart(attempt, StartResult.FAILED);
    }

    private void startOAuth(Session attempt, BrowserLauncher launcher) {
        try {
            if (!current(attempt)) return;
            transport.discover();
            if (!current(attempt)) return;
            JSONObject metadata = transport.issuer();
            if (!QaAccessFlow.isAllowedIssuerMetadata(metadata)) throw new IllegalStateException("metadata");
            String authorizationEndpoint = metadata.getString("authorization_endpoint");
            String tokenEndpoint = metadata.getString("token_endpoint");
            String registrationEndpoint = metadata.getString("registration_endpoint");
            JSONObject registrationBody = new JSONObject();
            registrationBody.put("application_type", "native");
            registrationBody.put("client_name", "Maestro Soporte QA");
            registrationBody.put("redirect_uris", new JSONArray().put(QaAccessFlow.CALLBACK));
            registrationBody.put("grant_types", new JSONArray().put("authorization_code"));
            registrationBody.put("response_types", new JSONArray().put("code"));
            registrationBody.put("token_endpoint_auth_method", "none");
            registrationBody.put("resource", QaAccessFlow.API);
            if (!current(attempt)) return;
            JSONObject registered = transport.register(registrationEndpoint, registrationBody);
            String clientId = registered.optString("client_id", "");
            if (registered.has("client_secret") || !containsExact(registered.optJSONArray("redirect_uris"), QaAccessFlow.CALLBACK)) {
                throw new IllegalStateException("registration");
            }
            String challenge = QaAccessFlow.pkceChallenge(attempt.verifier);
            synchronized (this) {
                if (!current(attempt)) return;
                if (!flow.setOAuthClient(attempt.generation, authorizationEndpoint, tokenEndpoint, registrationEndpoint, clientId) ||
                        !flow.awaitCallback(attempt.generation)) throw new IllegalStateException("registration");
                String state = flow.stateFor(attempt.generation);
                if (state == null) { discardExpiredAttempt(); return; }
                String url = authorizationEndpoint + "?response_type=code" +
                        "&client_id=" + QaSupportHttp.formEncode(clientId) +
                        "&redirect_uri=" + QaSupportHttp.formEncode(QaAccessFlow.CALLBACK) +
                        "&state=" + QaSupportHttp.formEncode(state) +
                        "&code_challenge=" + QaSupportHttp.formEncode(challenge) +
                        "&code_challenge_method=S256" +
                        "&resource=" + QaSupportHttp.formEncode(QaAccessFlow.API);
                if (!current(attempt)) return;
                if (launcher == null || !launcher.open(url)) throw new IllegalStateException("browser");
                attempt.browserOpened = true;
                settleStart(attempt, StartResult.OPENED);
            }
        } catch (Exception e) { failStart(attempt); }
    }

    private void exchange(QaAccessFlow.Callback callback) {
        String token = null;
        long expires = 0;
        try {
            String form = "grant_type=authorization_code" +
                    "&code=" + QaSupportHttp.formEncode(callback.code) +
                    "&redirect_uri=" + QaSupportHttp.formEncode(QaAccessFlow.CALLBACK) +
                    "&client_id=" + QaSupportHttp.formEncode(callback.clientId) +
                    "&code_verifier=" + QaSupportHttp.formEncode(callback.verifier) +
                    "&resource=" + QaSupportHttp.formEncode(QaAccessFlow.API);
            synchronized (this) {
                discardExpiredAttempt();
                if (session == null || session.generation != callback.generation) return;
            }
            JSONObject response = transport.exchange(callback.tokenEndpoint, form);
            if ("Bearer".equalsIgnoreCase(response.optString("token_type", ""))) {
                token = response.optString("access_token", "");
                expires = response.optLong("expires_in", 0);
            }
        } catch (Exception ignored) { }
        finally { finishExchange(callback, token, expires); }
    }

    private synchronized void finishExchange(QaAccessFlow.Callback callback, String token, long expires) {
        discardExpiredAttempt();
        if (session == null || session.generation != callback.generation) return;
        boolean published = flow.publishAccessToken(callback.generation, token, expires);
        if (!published) flow.fail(callback.generation);
        session = null;
        outcome = published ? Outcome.COMPLETADO : Outcome.FALLIDO;
    }

    void request(String method, String path, JSONObject body, RequestCallback callback) {
        final long generation;
        synchronized (this) {
            discardExpiredAttempt();
            generation = flow.generation();
        }
        try { io.execute(() -> runRequest(generation, method, path, body, callback)); }
        catch (RejectedExecutionException e) {
            finishRequest(generation, flow.supportRevision(), method, path, callback, null, QaSupportHttp.Error.NETWORK);
        }
    }

    private void runRequest(long generation, String method, String path, JSONObject body, RequestCallback callback) {
        final String access;
        final String support;
        final long revision;
        synchronized (this) {
            discardExpiredAttempt();
            if (!flow.isGenerationCurrent(generation)) { callback.result(null, QaSupportHttp.Error.CANCELLED); return; }
            access = flow.accessToken();
            support = flow.supportToken();
            revision = flow.supportRevision();
        }
        QaSupportHttp.Result result = null;
        QaSupportHttp.Error error;
        try {
            result = transport.request(method, path, body, access, support);
            error = result.error;
        } catch (QaSupportHttp.TransportException e) { error = e.error; }
        catch (RuntimeException e) { error = QaSupportHttp.Error.INVALID_RESPONSE; }
        finishRequest(generation, revision, method, path, callback, result, error);
    }

    private synchronized void finishRequest(long generation, long revision, String method, String path, RequestCallback callback,
                                            QaSupportHttp.Result result, QaSupportHttp.Error error) {
        discardExpiredAttempt();
        if (!flow.isGenerationCurrent(generation) || flow.supportRevision() != revision) { callback.result(null, QaSupportHttp.Error.CANCELLED); return; }
        if (error == QaSupportHttp.Error.SUPPORT_SESSION) {
            flow.updateSupportState(false, null);
        } else if (error == QaSupportHttp.Error.NONE && "/auth/me".equals(path) && "GET".equals(method) &&
                result.status >= 200 && result.status < 300 && result.json != null) {
            JSONObject license = result.json.optJSONObject("licencia");
            flow.updateSupportState(true, license == null ? null : license.toString());
        }
        callback.result(result, error);
    }

    private static boolean containsExact(JSONArray values, String expected) {
        if (values == null) return false;
        for (int i = 0; i < values.length(); i++) if (expected.equals(values.optString(i))) return true;
        return false;
    }
}
