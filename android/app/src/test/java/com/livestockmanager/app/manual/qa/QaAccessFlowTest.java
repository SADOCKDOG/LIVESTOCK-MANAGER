package com.livestockmanager.app.manual.qa;

import static org.junit.Assert.*;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class QaAccessFlowTest {
    private static final String CALLBACK = QaAccessFlow.CALLBACK;

    @Test public void consumesExactCallbackAndCodeVerifierAtomicallyOnlyOnce() {
        QaAccessFlow flow = new QaAccessFlow(() -> 1000L);
        long generation = flow.beginTransaction("verifier-synthetic", 1000L);
        String state = flow.stateFor(generation);
        flow.setOAuthClient(generation, QaAccessFlow.ISSUER + "/oauth/authorize", QaAccessFlow.ISSUER + "/oauth/token",
                QaAccessFlow.ISSUER + "/oauth/register", "synthetic-client");
        assertTrue(flow.awaitCallback(generation));

        QaAccessFlow.Callback accepted = flow.consumeCallback(CALLBACK + "?code=synthetic-code&state=" + state);
        assertNotNull(accepted);
        assertEquals(generation, accepted.generation);
        assertEquals("synthetic-code", accepted.code);
        assertEquals("verifier-synthetic", accepted.verifier);
        assertEquals(QaAccessFlow.ISSUER + "/oauth/token", accepted.tokenEndpoint);
        assertNull(flow.consumeCallback(CALLBACK + "?code=synthetic-code&state=" + state));
        assertTrue(flow.isGenerationCurrent(generation));
    }

    @Test public void independentlyRejectsMalformedAndMismatchedCallbacksWithoutDestroyingLiveTransaction() {
        QaAccessFlow flow = new QaAccessFlow(() -> 1000L);
        long generation = flow.beginTransaction("verifier", 1000L);
        flow.setOAuthClient(generation, QaAccessFlow.ISSUER + "/auth", QaAccessFlow.ISSUER + "/token",
                QaAccessFlow.ISSUER + "/register", "client");
        flow.awaitCallback(generation);
        String state = flow.stateFor(generation);
        assertNull(flow.consumeCallback("com.livestockmanager.app.manual:/oauth/callback?code=x&state=" + state));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNull(flow.consumeCallback("com.livestockmanager.app.manual.soporteqa://oauth/callback?code=x&state=" + state));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNull(flow.consumeCallback(CALLBACK + "?code=x&state=wrong"));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNull(flow.consumeCallback(CALLBACK + "?code=x&state=" + state + "&state=again"));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNull(flow.consumeCallback(CALLBACK + "?code=x&state=" + state + "#fragment"));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNull(flow.consumeCallback(CALLBACK + "?code=x"));
        assertTrue(flow.hasLiveTransaction(generation));
        assertNotNull(flow.consumeCallback(CALLBACK + "?code=good&state=" + state));
    }

    @Test public void expiryReleasesTransactionForFreshAttempt() {
        final long[] now = {5000L};
        QaAccessFlow flow = new QaAccessFlow(() -> now[0]);
        long expired = flow.beginTransaction("verifier1", now[0]);
        flow.setOAuthClient(expired, QaAccessFlow.ISSUER + "/auth", QaAccessFlow.ISSUER + "/token", QaAccessFlow.ISSUER + "/register", "client1");
        flow.awaitCallback(expired);
        now[0] += QaAccessFlow.TRANSACTION_TTL_MS + 1;
        assertNull(flow.consumeCallback(CALLBACK + "?code=late&state=" + flow.stateFor(expired)));
        assertFalse(flow.hasLiveTransaction(expired));
        long fresh = flow.beginTransaction("verifier2", now[0]);
        assertNotEquals(expired, fresh);
        assertTrue(flow.hasLiveTransaction(fresh));
    }

    @Test public void closeInvalidatesConcurrentWorkAndLatePublication() {
        QaAccessFlow flow = new QaAccessFlow(() -> 1000L);
        long generation = flow.beginTransaction("verifier", 1000L);
        flow.close();
        assertFalse(flow.isGenerationCurrent(generation));
        assertFalse(flow.publishAccessToken(generation, "synthetic-token", 60));
        assertEquals("ausente", flow.accessState());
    }

    @Test public void parsesOnlyThePinnedCloudflareChallengeAndMetadataFixtures() throws Exception {
        String challenge = "Bearer realm=\"qa\", resource_metadata=\"" + QaAccessFlow.RESOURCE_METADATA + "\"";
        assertEquals(QaAccessFlow.RESOURCE_METADATA, QaAccessFlow.resourceMetadataFromChallenge(challenge));
        assertNull(QaAccessFlow.resourceMetadataFromChallenge("Basic resource_metadata=\"" + QaAccessFlow.RESOURCE_METADATA + "\""));
        assertNull(QaAccessFlow.resourceMetadataFromChallenge("Bearer resource_metadata=\"https://evil.example/.well-known/cloudflare-access-protected-resource/\""));
        assertNull(QaAccessFlow.resourceMetadataFromChallenge("Bearer resource_metadata=\"" + QaAccessFlow.RESOURCE_METADATA + "#fragment\""));

        JSONObject resource = new JSONObject().put("resource", QaAccessFlow.API)
                .put("authorization_servers", new JSONArray().put(QaAccessFlow.ISSUER));
        assertTrue(QaAccessFlow.isAllowedResourceMetadata(resource));
        assertFalse(QaAccessFlow.isAllowedResourceMetadata(new JSONObject(resource.toString()).put("resource", "https://evil.example")));
        JSONObject issuer = new JSONObject().put("issuer", QaAccessFlow.ISSUER)
                .put("authorization_endpoint", QaAccessFlow.ISSUER + "/oauth/authorize")
                .put("token_endpoint", QaAccessFlow.ISSUER + "/oauth/token")
                .put("registration_endpoint", QaAccessFlow.ISSUER + "/oauth/register")
                .put("grant_types_supported", new JSONArray().put("authorization_code"))
                .put("response_types_supported", new JSONArray().put("code"))
                .put("token_endpoint_auth_methods_supported", new JSONArray().put("none"))
                .put("code_challenge_methods_supported", new JSONArray().put("S256"));
        assertTrue(QaAccessFlow.isAllowedIssuerMetadata(issuer));
        assertFalse(QaAccessFlow.isAllowedIssuerMetadata(new JSONObject(issuer.toString()).put("token_endpoint_auth_methods_supported", new JSONArray().put("client_secret_basic"))));
        assertFalse(QaAccessFlow.isAllowedIssuerMetadata(new JSONObject(issuer.toString()).put("code_challenge_methods_supported", new JSONArray().put("plain"))));
    }

    @Test public void derivesRfc7636ChallengeWithApi24CompatibleBase64Url() throws Exception {
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
                QaAccessFlow.pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"));
    }

    @Test public void allowsOnlyNativeSupportRoutesAndMethods() {
        assertTrue(QaAccessFlow.isAllowedRequest("GET", "/auth/me"));
        assertTrue(QaAccessFlow.isAllowedRequest("POST", "/tickets/00000000-0000-4000-8000-000000000001/responder"));
        assertFalse(QaAccessFlow.isAllowedRequest("DELETE", "/tickets/00000000-0000-4000-8000-000000000001"));
        assertFalse(QaAccessFlow.isAllowedRequest("GET", "https://evil.example/"));
        assertFalse(QaAccessFlow.isAllowedRequest("GET", "/tickets/not-a-uuid"));
        assertFalse(QaAccessFlow.isAllowedRequest("GET", "/tickets?url=https://evil.example"));
    }
}
