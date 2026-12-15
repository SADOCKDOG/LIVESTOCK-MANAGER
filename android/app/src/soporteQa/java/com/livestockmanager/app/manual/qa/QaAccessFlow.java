package com.livestockmanager.app.manual.qa;

import org.json.JSONArray;
import org.json.JSONObject;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Map;

final class QaAccessFlow {
    static final String API = "https://livestock-manager-support-api-qa.livestock-desktop.workers.dev";
    static final String ISSUER = "https://livestock-desktop.cloudflareaccess.com";
    static final String CALLBACK = "com.livestockmanager.app.manual.soporteqa:/oauth/callback";
    static final String RESOURCE_METADATA_PATH = "/.well-known/cloudflare-access-protected-resource/";
    static final String RESOURCE_METADATA = API + RESOURCE_METADATA_PATH;
    static final String AUTH_METADATA = ISSUER + "/.well-known/oauth-authorization-server";
    static final long TRANSACTION_TTL_MS = 5 * 60 * 1000L;
    interface TimeSource { long now(); }
    enum Phase { DISCOVERING, WAITING_CALLBACK, EXCHANGING }

    static final class Callback {
        final long generation;
        final String code;
        final String verifier;
        final String tokenEndpoint;
        final String clientId;
        Callback(long generation, String code, String verifier, String tokenEndpoint, String clientId) {
            this.generation = generation; this.code = code; this.verifier = verifier;
            this.tokenEndpoint = tokenEndpoint; this.clientId = clientId;
        }
    }
    private static final class Transaction {
        final long generation;
        final String state;
        final String verifier;
        final long startedAt;
        Phase phase = Phase.DISCOVERING;
        String authorizationEndpoint;
        String tokenEndpoint;
        String registrationEndpoint;
        String clientId;
        Transaction(long generation, String state, String verifier, long startedAt) {
            this.generation = generation; this.state = state; this.verifier = verifier; this.startedAt = startedAt;
        }
    }

    private final TimeSource clock;
    private final SecureRandom random = new SecureRandom();
    private long generation;
    private Transaction transaction;
    private String accessToken;
    private long accessExpiresAt;
    private String supportToken;
    // Cambia con cada sesión de Soporte; una respuesta de otra revisión ya no vale.
    private long supportRevision;
    private boolean supportSession;
    private String licenseJson;

    QaAccessFlow() { this(System::currentTimeMillis); }
    QaAccessFlow(TimeSource clock) { this.clock = clock; }

    synchronized long beginTransaction(String verifier) { return beginTransaction(verifier, clock.now()); }

    synchronized long beginTransaction(String verifier, long startedAt) {
        expireIfNeeded();
        if (transaction != null || verifier == null || verifier.isEmpty() || verifier.length() > 128) return -1;
        long id = ++generation;
        byte[] bytes = new byte[32]; random.nextBytes(bytes);
        transaction = new Transaction(id, QaBase64Url.encode(bytes), verifier, startedAt);
        return id;
    }
    synchronized String stateFor(long id) { return isCurrent(id) ? transaction.state : null; }

    synchronized boolean setOAuthClient(long id, String authorization, String token, String registration, String client) {
        if (!isCurrent(id) || !isAllowedEndpoint(authorization) || !isAllowedEndpoint(token) || !isAllowedEndpoint(registration) ||
                client == null || client.isEmpty() || client.length() > 512) return false;
        transaction.authorizationEndpoint = authorization;
        transaction.tokenEndpoint = token;
        transaction.registrationEndpoint = registration;
        transaction.clientId = client;
        return true;
    }
    synchronized boolean awaitCallback(long id) {
        if (!isCurrent(id) || transaction.phase != Phase.DISCOVERING || transaction.authorizationEndpoint == null ||
                transaction.tokenEndpoint == null || transaction.clientId == null) return false;
        transaction.phase = Phase.WAITING_CALLBACK;
        return true;
    }

    synchronized Callback consumeCallback(String value) {
        expireIfNeeded();
        if (transaction == null || transaction.phase != Phase.WAITING_CALLBACK) return null;
        try {
            if (value == null || value.length() > 8192) return null;
            URI uri = new URI(value);
            if (!"com.livestockmanager.app.manual.soporteqa".equals(uri.getScheme()) || uri.getRawAuthority() != null ||
                    !"/oauth/callback".equals(uri.getRawPath()) || uri.getRawFragment() != null || uri.getRawUserInfo() != null) return null;
            Map<String, String> query = uniqueQuery(uri.getRawQuery());
            String code = query.get("code"), state = query.get("state");
            if (query.size() != 2 || code == null || code.isEmpty() || code.length() > 4096 || code.matches(".*[\\r\\n\\s].*") ||
                    state == null || !constantTimeEquals(transaction.state, state)) return null;
            transaction.phase = Phase.EXCHANGING;
            return new Callback(transaction.generation, code, transaction.verifier, transaction.tokenEndpoint, transaction.clientId);
        } catch (Exception ignored) { return null; }
    }

    synchronized boolean isCurrent(long id) {
        expireIfNeeded();
        return transaction != null && transaction.generation == id;
    }
    synchronized boolean hasLiveTransaction(long id) { return isCurrent(id); }
    synchronized boolean isGenerationCurrent(long id) {
        expireIfNeeded();
        return generation == id;
    }
    synchronized long generation() { expireIfNeeded(); return generation; }
    synchronized boolean publishAccessToken(long id, String token, long expiresInSeconds) {
        expireIfNeeded();
        if (transaction == null || transaction.generation != id || transaction.phase != Phase.EXCHANGING ||
                token == null || token.isEmpty() || token.length() > 8192 || expiresInSeconds <= 0) return false;
        accessToken = token;
        long now = clock.now();
        accessExpiresAt = now + Math.min(expiresInSeconds, 86_400L) * 1000L;
        transaction = null;
        return true;
    }
    synchronized void fail(long id) {
        expireIfNeeded();
        if (transaction != null && transaction.generation == id) { transaction = null; generation++; }
    }
    synchronized void close() {
        generation++;
        transaction = null;
        accessToken = null; accessExpiresAt = 0;
        supportToken = null; supportSession = false; licenseJson = null; supportRevision++;
    }
    synchronized boolean cancelAbandonedBrowser() {
        expireIfNeeded();
        if (transaction == null || transaction.phase != Phase.WAITING_CALLBACK) return false;
        transaction = null; generation++; return true;
    }
    private void expireIfNeeded() {
        if (transaction != null && (clock.now() < transaction.startedAt || clock.now() - transaction.startedAt >= TRANSACTION_TTL_MS)) {
            transaction = null; generation++;
        }
    }

    synchronized String accessToken() { return accessToken != null && clock.now() < accessExpiresAt ? accessToken : null; }
    synchronized String accessState() { return accessToken() == null ? (accessToken == null ? "ausente" : "caducada") : "activa"; }
    synchronized void setSupportSessionForTest(String token, String license) { supportRevision++; supportToken = token; supportSession = token != null; licenseJson = license; }
    /** La licencia queda sin publicar hasta que /auth/me la confirme. */
    synchronized void provisionSupportToken(String token) {
        if (token == null || token.isEmpty()) return;
        supportRevision++;
        supportToken = token; supportSession = true; licenseJson = null;
    }
    synchronized long supportRevision() { return supportRevision; }
    synchronized String supportToken() { return supportToken; }
    synchronized boolean hasSupportSession() { return supportSession && supportToken != null; }
    synchronized void updateSupportState(boolean active, String license) { supportSession = active; licenseJson = license; if (!active) { supportToken = null; supportRevision++; } }
    synchronized String licenseJson() { return licenseJson; }

    static String resourceMetadataFromChallenge(String challenge) {
        if (challenge == null) return null;
        String text = challenge.trim();
        int space = text.indexOf(' ');
        if (space < 0 || !"Bearer".equalsIgnoreCase(text.substring(0, space))) return null;
        String parameters = text.substring(space + 1);
        String found = null;
        for (String part : splitChallengeParameters(parameters)) {
            int equals = part.indexOf('=');
            if (equals <= 0) continue;
            String key = part.substring(0, equals).trim();
            String value = part.substring(equals + 1).trim();
            if (!"resource_metadata".equals(key)) continue;
            if (found != null || value.length() < 2 || value.charAt(0) != '"' || value.charAt(value.length() - 1) != '"') return null;
            found = value.substring(1, value.length() - 1);
        }
        return isAllowedResourceMetadataUrl(found) ? found : null;
    }
    private static String[] splitChallengeParameters(String raw) {
        java.util.ArrayList<String> parts = new java.util.ArrayList<>();
        StringBuilder current = new StringBuilder(); boolean quoted = false; boolean escaped = false;
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (escaped) { current.append(c); escaped = false; continue; }
            if (c == '\\' && quoted) { current.append(c); escaped = true; continue; }
            if (c == '"') quoted = !quoted;
            if (c == ',' && !quoted) { parts.add(current.toString()); current.setLength(0); }
            else current.append(c);
        }
        parts.add(current.toString());
        return parts.toArray(new String[0]);
    }
    static boolean isAllowedResourceMetadataUrl(String value) {
        try {
            URI uri = new URI(value);
            return "https".equals(uri.getScheme()) && API_HOST.equalsIgnoreCase(uri.getHost()) &&
                    (uri.getPort() == -1 || uri.getPort() == 443) && uri.getRawUserInfo() == null && uri.getRawQuery() == null &&
                    uri.getRawFragment() == null && RESOURCE_METADATA_PATH.equals(uri.getRawPath());
        } catch (Exception e) { return false; }
    }
    private static final String API_HOST = "livestock-manager-support-api-qa.livestock-desktop.workers.dev";

    static boolean isAllowedEndpoint(String value) {
        try {
            URI uri = new URI(value);
            return "https".equals(uri.getScheme()) && ISSUER_HOST.equalsIgnoreCase(uri.getHost()) &&
                    (uri.getPort() == -1 || uri.getPort() == 443) && uri.getRawUserInfo() == null && uri.getRawQuery() == null &&
                    uri.getRawFragment() == null && uri.getRawPath() != null && uri.getRawPath().startsWith("/") &&
                    !uri.getRawPath().contains("..") && !uri.getRawPath().contains("\\") &&
                    !uri.getRawPath().toLowerCase().contains("%2e") && !uri.getRawPath().toLowerCase().contains("%2f") &&
                    !uri.getRawPath().toLowerCase().contains("%5c");
        } catch (Exception e) { return false; }
    }
    private static final String ISSUER_HOST = "livestock-desktop.cloudflareaccess.com";

    static boolean isAllowedResourceMetadata(JSONObject metadata) {
        if (metadata == null || !API.equals(metadata.optString("resource", ""))) return false;
        JSONArray servers = metadata.optJSONArray("authorization_servers");
        if (servers == null) return false;
        for (int i = 0; i < servers.length(); i++) if (ISSUER.equals(servers.optString(i))) return true;
        return false;
    }
    static boolean isAllowedIssuerMetadata(JSONObject metadata) {
        if (metadata == null || !ISSUER.equals(metadata.optString("issuer", "")) ||
                !isAllowedEndpoint(metadata.optString("authorization_endpoint", "")) ||
                !isAllowedEndpoint(metadata.optString("token_endpoint", "")) ||
                !isAllowedEndpoint(metadata.optString("registration_endpoint", ""))) return false;
        return contains(metadata.optJSONArray("grant_types_supported"), "authorization_code") &&
                contains(metadata.optJSONArray("response_types_supported"), "code") &&
                contains(metadata.optJSONArray("token_endpoint_auth_methods_supported"), "none") &&
                contains(metadata.optJSONArray("code_challenge_methods_supported"), "S256");
    }
    private static boolean contains(JSONArray values, String expected) {
        if (values == null) return false;
        for (int i = 0; i < values.length(); i++) if (expected.equals(values.optString(i))) return true;
        return false;
    }

    static boolean isAllowedRequest(String method, String path) {
        if (method == null || path == null || path.indexOf('?') >= 0 || path.indexOf('#') >= 0 || path.startsWith("//") || path.contains("\\")) return false;
        if ("GET".equals(method)) return "/".equals(path) || "/auth/me".equals(path) || "/tickets".equals(path) || path.matches("/tickets/" + UUID);
        if (!"POST".equals(method)) return false;
        return "/tickets".equals(path) || "/tickets/confirm".equals(path) || path.matches("/tickets/" + UUID + "/(responder|confirmar)");
    }
    private static final String UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}";

    static String pkceChallenge(String verifier) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
        return QaBase64Url.encode(hash);
    }
    static String randomChallengeVerifier(SecureRandom random) throws Exception {
        String verifier;
        do {
            byte[] bytes = new byte[64]; random.nextBytes(bytes);
            verifier = QaBase64Url.encode(bytes);
            String challenge = pkceChallenge(verifier);
            if (!challenge.isEmpty() && Character.isLetterOrDigit(challenge.charAt(0))) return verifier;
        } while (true);
    }
    private static Map<String,String> uniqueQuery(String query) throws Exception {
        if (query == null || query.isEmpty()) return new HashMap<>();
        Map<String,String> result = new HashMap<>();
        for (String pair : query.split("&", -1)) {
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8.name());
            String value = parts.length == 2 ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8.name()) : "";
            if (key.isEmpty() || result.containsKey(key)) throw new IllegalArgumentException("duplicate");
            result.put(key, value);
        }
        return result;
    }
    private static boolean constantTimeEquals(String left, String right) {
        return MessageDigest.isEqual(left.getBytes(StandardCharsets.UTF_8), right.getBytes(StandardCharsets.UTF_8));
    }
}
