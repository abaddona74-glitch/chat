package com.chatapp.mobile;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Replaces Capacitor's MessagingService (see AndroidManifest.xml) so that incoming-call pushes are
 * shown as a Telegram-style call notification even when the app is closed. Everything else is passed
 * to Capacitor unchanged.
 */
public class ChatMessagingService extends MessagingService {

    /** A call push older than this is stale (phone was offline) and must not ring. */
    private static final long MAX_CALL_PUSH_AGE_MS = 40_000;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        String kind = data.get("kind");

        if ("incoming-call".equals(kind)) {
            // App on screen: the socket already delivered the offer and the in-app banner is showing.
            if (MainActivity.isInForeground()) {
                return;
            }
            long sentAt = parseLong(data.get("sentAt"));
            if (sentAt > 0 && System.currentTimeMillis() - sentAt > MAX_CALL_PUSH_AGE_MS) {
                return;
            }
            IncomingCallPlugin.showCallNotification(
                    getApplicationContext(),
                    data.get("callerName"),
                    "1".equals(data.get("isGroup")),
                    data.get("callerId"),
                    data.get("callId"));
            return;
        }

        if ("call-cancel".equals(kind)) {
            IncomingCallPlugin.cancelIfMatches(getApplicationContext(), data.get("callId"));
            return;
        }

        super.onMessageReceived(remoteMessage);
    }

    private static long parseLong(String value) {
        if (value == null) {
            return 0;
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
