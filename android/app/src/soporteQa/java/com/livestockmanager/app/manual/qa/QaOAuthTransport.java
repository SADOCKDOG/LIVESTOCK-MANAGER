package com.livestockmanager.app.manual.qa;

import org.json.JSONObject;

/** Inyección local para pruebas; producción usa QaSupportHttp sin red en tests. */
interface QaOAuthTransport {
    JSONObject discover() throws QaSupportHttp.TransportException;
    JSONObject issuer() throws QaSupportHttp.TransportException;
    JSONObject register(String endpoint, JSONObject body) throws QaSupportHttp.TransportException;
    JSONObject exchange(String endpoint, String form) throws QaSupportHttp.TransportException;
    QaSupportHttp.Result request(String method, String path, JSONObject body, String access, String support) throws QaSupportHttp.TransportException;

    static QaOAuthTransport system() {
        return new QaOAuthTransport() {
            public JSONObject discover() throws QaSupportHttp.TransportException { return QaSupportHttp.discoverResourceMetadata(); }
            public JSONObject issuer() throws QaSupportHttp.TransportException { return QaSupportHttp.getOAuthJson(QaAccessFlow.AUTH_METADATA, false); }
            public JSONObject register(String endpoint, JSONObject body) throws QaSupportHttp.TransportException { return QaSupportHttp.postOAuthJson(endpoint, body); }
            public JSONObject exchange(String endpoint, String form) throws QaSupportHttp.TransportException { return QaSupportHttp.postOAuthForm(endpoint, form); }
            public QaSupportHttp.Result request(String method, String path, JSONObject body, String access, String support) throws QaSupportHttp.TransportException {
                return QaSupportHttp.request(method, path, body, access, support);
            }
        };
    }
}
