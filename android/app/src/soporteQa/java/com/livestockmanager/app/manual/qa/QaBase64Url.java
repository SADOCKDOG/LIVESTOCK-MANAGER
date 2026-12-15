package com.livestockmanager.app.manual.qa;

/** RFC 4648 base64url, unpadded; available on Android API 24 without desugaring. */
final class QaBase64Url {
    private static final char[] ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".toCharArray();
    private QaBase64Url() { }

    static String encode(byte[] bytes) {
        StringBuilder out = new StringBuilder((bytes.length * 4 + 2) / 3);
        int i = 0;
        while (i + 3 <= bytes.length) {
            int n = ((bytes[i++] & 0xff) << 16) | ((bytes[i++] & 0xff) << 8) | (bytes[i++] & 0xff);
            out.append(ALPHABET[(n >>> 18) & 63]).append(ALPHABET[(n >>> 12) & 63])
                    .append(ALPHABET[(n >>> 6) & 63]).append(ALPHABET[n & 63]);
        }
        int remaining = bytes.length - i;
        if (remaining == 1) {
            int n = (bytes[i] & 0xff) << 16;
            out.append(ALPHABET[(n >>> 18) & 63]).append(ALPHABET[(n >>> 12) & 63]);
        } else if (remaining == 2) {
            int n = ((bytes[i] & 0xff) << 16) | ((bytes[i + 1] & 0xff) << 8);
            out.append(ALPHABET[(n >>> 18) & 63]).append(ALPHABET[(n >>> 12) & 63]).append(ALPHABET[(n >>> 6) & 63]);
        }
        return out.toString();
    }
}
