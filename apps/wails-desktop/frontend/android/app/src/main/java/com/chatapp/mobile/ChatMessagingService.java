package com.chatapp.mobile;

import android.content.Intent;
import android.os.Bundle;
import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Replaces Capacitor's MessagingService (see AndroidManifest.xml) so that incoming-call pushes are
 * shown as a Telegram-style call notification even when the app is closed, and messages with the
 * chat's photo. Everything else is passed to Capacitor unchanged.
 */
public class ChatMessagingService extends MessagingService {

    /** A call push older than this is stale (phone was offline) and must not ring. */
    private static final long MAX_CALL_PUSH_AGE_MS = 40_000;

    /**
     * The server sends messages with ready text, which Firebase shows by itself (older versions of the
     * app count on that). Taking the mark off hands them to {@link #onMessageReceived} instead.
     */
    @Override
    public void handleIntent(Intent intent) {
        Bundle extras = intent.getExtras();
        if (extras != null && isMessage(extras.getString("kind"))) {
            for (String prefix : new String[] {"gcm.n.", "gcm.notification."}) {
                for (String key : new String[] {"title", "body"}) {
                    String value = extras.getString(prefix + key);
                    if (value != null) {
                        intent.putExtra(key, value);
                    }
                }
                intent.removeExtra(prefix + "e");
            }
        }
        super.handleIntent(intent);
    }

    private static boolean isMessage(String kind) {
        return "message".equals(kind) || "group-message".equals(kind);
    }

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

        if (isMessage(kind) && data.get("title") != null) {
            // On screen the app shows new messages itself.
            if (!MainActivity.isInForeground()) {
                boolean group = "group-message".equals(kind);
                ChatNotificationPlugin.showMessage(
                        getApplicationContext(),
                        data.get("title"),
                        data.get("body"),
                        group ? "group" : "user",
                        data.get(group ? "groupId" : "senderId"),
                        data.get("messageId"),
                        data.get("avatar"));
            }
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
