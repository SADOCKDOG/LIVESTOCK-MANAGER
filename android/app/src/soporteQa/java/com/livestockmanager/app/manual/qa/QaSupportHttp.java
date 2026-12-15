package com.livestockmanager.app.manual.qa;

import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

final class QaSupportHttp {
    static final int MAX_REQUEST_BYTES = 64 * 1024;
    static final int MAX_OAUTH_RESPONSE_BYTES = 64 * 1024;
    // El Worker conserva 50 respuestas de 4000 unidades UTF-16 más la ficha. Con el peor
    // escape JSON (6 bytes por unidad) son unos 1,3 MiB: 2 MiB admite todo hilo válido.
    static final int MAX_SUPPORT_RESPONSE_BYTES = 2 * 1024 * 1024;
    static final int CONNECT_TIMEOUT_MS = 10_000;
    static final int READ_TIMEOUT_MS = 15_000;
    enum Error { NONE, CANCELLED, ACCESS_REQUIRED, SUPPORT_SESSION, REDIRECT_REJECTED, NETWORK, TIMEOUT, INVALID_RESPONSE, PAYLOAD_TOO_LARGE, REQUEST_NOT_ALLOWED }
    interface ConnectionFactory { HttpURLConnection open(URL url) throws IOException; }
    private static ConnectionFactory factory = url -> (HttpURLConnection) url.openConnection();
    static synchronized void setConnectionFactoryForTest(ConnectionFactory value) { factory = value; }
    static synchronized void resetConnectionFactoryForTest() { factory = url -> (HttpURLConnection) url.openConnection(); }
    private static synchronized HttpURLConnection open(URL url) throws IOException { return factory.open(url); }

    static final class ClientState {
        final Error error;
        ClientState(Error error) { this.error = error; }
    }
    static final class Result {
        final int status;
        final JSONObject json;
        final Error error;
        Result(int status, JSONObject json, Error error) { this.status = status; this.json = json; this.error = error; }
    }
    static final class TransportException extends Exception {
        final Error error;
        TransportException(Error error) { super(error.name()); this.error = error; }
    }

    static ClientState classify(int status, String contentType, JSONObject json, String wwwAuthenticate, boolean accessTokenPresent) {
        if (status >= 300 && status < 400) return new ClientState(Error.REDIRECT_REJECTED);
        if (!accessTokenPresent) return new ClientState(Error.ACCESS_REQUIRED);
        if (status == 401 || status == 403) {
            if (!"application/json".equals(baseType(contentType))) return new ClientState(Error.ACCESS_REQUIRED);
            if (status == 401 && QaAccessFlow.resourceMetadataFromChallenge(wwwAuthenticate) != null) return new ClientState(Error.ACCESS_REQUIRED);
            if (json == null) return new ClientState(Error.ACCESS_REQUIRED);
            String code = json.optString("codigo", "");
            if ("ACCESS_QA_REQUERIDO".equals(code)) return new ClientState(Error.ACCESS_REQUIRED);
            String error = json.optString("error", "");
            if (status == 401 && ("Falta el token de sesion".equals(error) || "Sesion no valida o caducada".equals(error) || "Usuario no encontrado".equals(error))) {
                return new ClientState(Error.SUPPORT_SESSION);
            }
            if (status == 401) return new ClientState(Error.ACCESS_REQUIRED);
            // Los 403 JSON legítimos se entregan intactos al adaptador; nunca son sesión caducada.
            if (json.has("error") || json.has("codigo")) return new ClientState(Error.NONE);
            return new ClientState(Error.ACCESS_REQUIRED);
        }
        return new ClientState(Error.NONE);
    }

    static Result request(String method, String path, JSONObject body, String accessToken, String supportToken) throws TransportException {
        if (!QaAccessFlow.isAllowedRequest(method, path) || ("GET".equals(method) && body != null)) throw new TransportException(Error.REQUEST_NOT_ALLOWED);
        if (accessToken == null || accessToken.isEmpty()) throw new TransportException(Error.ACCESS_REQUIRED);
        HttpURLConnection connection = null;
        try {
            connection = open(new URL(QaAccessFlow.API + path));
            prepare(connection, method);
            connection.setRequestProperty("Authorization", "Bearer " + accessToken);
            if (supportToken != null && !supportToken.isEmpty()) connection.setRequestProperty("X-Support-Authorization", "Bearer " + supportToken);
            if (body != null) writeBody(connection, body.toString(), "application/json; charset=utf-8");
            int status = connection.getResponseCode();
            String type = baseType(connection.getContentType());
            String text = readBounded(status >= 400 ? connection.getErrorStream() : connection.getInputStream(), MAX_SUPPORT_RESPONSE_BYTES);
            if (status >= 300 && status < 400) return new Result(status, null, Error.REDIRECT_REJECTED);
            JSONObject json = parseJsonIfExpected(status, type, text);
            ClientState state = classify(status, type, json, connection.getHeaderField("WWW-Authenticate"), true);
            return new Result(status, json, state.error);
        } catch (java.net.SocketTimeoutException e) { throw new TransportException(Error.TIMEOUT); }
        catch (TransportException e) { throw e; }
        catch (IOException | RuntimeException e) { throw new TransportException(Error.NETWORK); }
        finally { if (connection != null) connection.disconnect(); }
    }

    static JSONObject discoverResourceMetadata() throws TransportException {
        HttpURLConnection challenge = null;
        try {
            challenge = open(new URL(QaAccessFlow.API + "/"));
            prepare(challenge, "GET");
            int status = challenge.getResponseCode();
            if (status >= 300 && status < 400) throw new TransportException(Error.REDIRECT_REJECTED);
            if (status != 401) throw new TransportException(Error.INVALID_RESPONSE);
            String url = QaAccessFlow.resourceMetadataFromChallenge(challenge.getHeaderField("WWW-Authenticate"));
            if (url == null) throw new TransportException(Error.REQUEST_NOT_ALLOWED);
            JSONObject resource = getOAuthJson(url, true);
            if (!QaAccessFlow.isAllowedResourceMetadata(resource)) throw new TransportException(Error.INVALID_RESPONSE);
            return resource;
        } catch (TransportException e) { throw e; }
        catch (IOException e) { throw new TransportException(Error.NETWORK); }
        finally { if (challenge != null) challenge.disconnect(); }
    }

    static JSONObject getOAuthJson(String endpoint, boolean resourceMetadata) throws TransportException {
        if (resourceMetadata ? !QaAccessFlow.isAllowedResourceMetadataUrl(endpoint) : !QaAccessFlow.isAllowedEndpoint(endpoint)) {
            throw new TransportException(Error.REQUEST_NOT_ALLOWED);
        }
        return oauthJson(endpoint, null, "application/json");
    }
    static JSONObject postOAuthForm(String endpoint, String form) throws TransportException {
        if (!QaAccessFlow.isAllowedEndpoint(endpoint) || form == null || form.getBytes(StandardCharsets.UTF_8).length > 8192) throw new TransportException(Error.REQUEST_NOT_ALLOWED);
        return oauthJson(endpoint, form, "application/x-www-form-urlencoded; charset=utf-8");
    }
    static JSONObject postOAuthJson(String endpoint, JSONObject body) throws TransportException {
        if (!QaAccessFlow.isAllowedEndpoint(endpoint) || body == null || body.toString().getBytes(StandardCharsets.UTF_8).length > 8192) throw new TransportException(Error.REQUEST_NOT_ALLOWED);
        return oauthJson(endpoint, body.toString(), "application/json; charset=utf-8");
    }

    private static JSONObject oauthJson(String endpoint, String form, String contentType) throws TransportException {
        HttpURLConnection connection = null;
        try {
            connection = open(new URL(endpoint));
            prepare(connection, form == null ? "GET" : "POST");
            if (form != null) writeBody(connection, form, contentType);
            int status = connection.getResponseCode();
            if (status >= 300 && status < 400) throw new TransportException(Error.REDIRECT_REJECTED);
            if (status != 200 && !(form != null && status == 201)) throw new TransportException(Error.INVALID_RESPONSE);
            String type = baseType(connection.getContentType());
            if (!"application/json".equals(type)) throw new TransportException(Error.INVALID_RESPONSE);
            return new JSONObject(readBounded(connection.getInputStream(), MAX_OAUTH_RESPONSE_BYTES));
        } catch (java.net.SocketTimeoutException e) { throw new TransportException(Error.TIMEOUT); }
        catch (TransportException e) { throw e; }
        catch (IOException | JSONException | RuntimeException e) { throw new TransportException(Error.NETWORK); }
        finally { if (connection != null) connection.disconnect(); }
    }

    private static void prepare(HttpURLConnection connection, String method) throws IOException {
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setRequestMethod(method);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept", "application/json");
        if ("POST".equals(method)) connection.setRequestProperty("Connection", "close");
    }
    private static void writeBody(HttpURLConnection connection, String body, String contentType) throws IOException, TransportException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_REQUEST_BYTES) throw new TransportException(Error.PAYLOAD_TOO_LARGE);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", contentType);
        connection.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
    }
    private static JSONObject parseJsonIfExpected(int status, String type, String body) throws TransportException {
        if (!"application/json".equals(type)) return null;
        if (body.isEmpty() && status == 204) return null;
        try { return new JSONObject(body); }
        catch (JSONException e) { throw new TransportException(Error.INVALID_RESPONSE); }
    }
    private static String readBounded(InputStream input, int limit) throws IOException, TransportException {
        if (input == null) return "";
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096]; int count, total = 0;
            while ((count = in.read(buffer)) != -1) {
                total += count;
                if (total > limit) throw new TransportException(Error.PAYLOAD_TOO_LARGE);
                out.write(buffer, 0, count);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }
    static String formEncode(String value) {
        try { return URLEncoder.encode(value, StandardCharsets.UTF_8.name()); }
        catch (Exception e) { return ""; }
    }
    private static String baseType(String value) {
        return value == null ? "" : value.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
    }
    static boolean shouldRetry(String method, Error error) { return false; }
}
