package com.chatapp.mobile;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Telegram-style incoming call notification (Android CallStyle): heads-up banner from the top
 * with red "decline" and green "answer" handset buttons, also shown on the lock screen.
 *
 * JS: IncomingCall.show({ callerName, isGroup }), IncomingCall.hide(),
 *     addListener("callAction", ({ action }) => ...) where action is "answer" | "decline" | "open".
 */
@CapacitorPlugin(name = "IncomingCall")
public class IncomingCallPlugin extends Plugin {

    // Channel sound cannot be changed after creation, so a new sound needs a new channel id.
    // v3: phone's own ringtone instead of the bundled incoming_call.wav.
    static final String CHANNEL_ID = "incoming-calls-v3";
    private static final String[] OLD_CHANNEL_IDS = {"incoming-calls-v2"};
    static final int NOTIFICATION_ID = 7002;
    static final String ACTION_ANSWER = "com.chatapp.mobile.CALL_ANSWER";
    static final String ACTION_DECLINE = "com.chatapp.mobile.CALL_DECLINE";
    static final String ACTION_OPEN = "com.chatapp.mobile.CALL_OPEN";

    private static IncomingCallPlugin instance;

    @Override
    public void load() {
        instance = this;
        ensureChannel(getContext());
        // Cold start from the notification's "answer" button.
        if (getActivity() != null) {
            handleIntent(getActivity().getIntent());
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void show(PluginCall call) {
        Context ctx = getContext();
        String callerName = call.getString("callerName", "");
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "Noma'lum";
        }
        boolean isGroup = Boolean.TRUE.equals(call.getBoolean("isGroup", false));

        JSObject result = new JSObject();
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            result.put("shown", false);
            call.resolve(result);
            return;
        }

        try {
            boolean shown = showCallNotification(ctx, callerName, isGroup, call.getString("callerId", ""), null);
            result.put("shown", shown);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to show incoming call notification: " + e.getMessage(), e);
        }
    }

    /** Current ringing call (from push), so a late "call-cancel" for an older call is ignored. */
    private static volatile String currentCallId;

    /**
     * Calls already cancelled. FCM may deliver "call-cancel" before the "incoming-call" push of the
     * same call; that late push must not start ringing for a call that is already over.
     */
    private static final java.util.Set<String> cancelledCallIds =
            java.util.Collections.synchronizedSet(new java.util.LinkedHashSet<>());

    private static void rememberCancelled(String callId) {
        if (callId == null || callId.isEmpty()) {
            return;
        }
        synchronized (cancelledCallIds) {
            cancelledCallIds.add(callId);
            java.util.Iterator<String> it = cancelledCallIds.iterator();
            while (cancelledCallIds.size() > 20 && it.hasNext()) {
                it.next();
                it.remove();
            }
        }
    }

    /**
     * Builds and posts the CallStyle notification. Used by the JS plugin call (app running in background)
     * and by {@link ChatMessagingService} (app closed, woken by a data-only FCM push).
     */
    static boolean showCallNotification(Context ctx, String callerName, boolean isGroup, String callerId, String callId) {
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        if (callId != null && cancelledCallIds.contains(callId)) {
            return false;
        }
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "Noma'lum";
        }
        ensureChannel(ctx);
        currentCallId = callId;
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        PendingIntent openIntent = PendingIntent.getActivity(ctx, 7101, activityIntent(ctx, ACTION_OPEN, callerId), flags);
        PendingIntent answerIntent = PendingIntent.getActivity(ctx, 7102, activityIntent(ctx, ACTION_ANSWER, callerId), flags);
        Intent decline = new Intent(ctx, CallActionReceiver.class).setAction(ACTION_DECLINE);
        PendingIntent declineIntent = PendingIntent.getBroadcast(ctx, 7103, decline, flags);

        Person caller = new Person.Builder().setName(callerName).setImportant(true).build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_call)
                .setContentTitle(callerName)
                .setContentText(isGroup ? "Guruh qo'ng'irog'i" : "Kiruvchi qo'ng'iroq")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setTimeoutAfter(65_000)
                .setContentIntent(openIntent)
                // Required for CallStyle (no foreground service). When the phone is in use the system
                // shows a heads-up banner instead of launching anything.
                .setFullScreenIntent(openIntent, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, declineIntent, answerIntent));

        android.app.Notification notification = builder.build();
        // Keep ringing (repeat the ringtone) until answered, declined or cancelled — like a real phone call.
        notification.flags |= android.app.Notification.FLAG_INSISTENT;
        NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, notification);
        return true;
    }

    /** "call-cancel" push: remove the notification unless it already belongs to a newer call. */
    static void cancelIfMatches(Context ctx, String callId) {
        rememberCancelled(callId);
        String current = currentCallId;
        if (current != null && callId != null && !callId.isEmpty() && !current.equals(callId)) {
            return;
        }
        cancel(ctx);
    }

    @PluginMethod
    public void hide(PluginCall call) {
        cancel(getContext());
        call.resolve();
    }

    /** Called by {@link CallActionReceiver} when the red button is pressed (app stays in background). */
    static void onDecline(Context ctx) {
        cancel(ctx);
        IncomingCallPlugin plugin = instance;
        if (plugin != null) {
            plugin.emit("decline", null);
        }
    }

    static void cancel(Context ctx) {
        currentCallId = null;
        NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID);
    }

    private void handleIntent(Intent intent) {
        if (intent == null || intent.getAction() == null) {
            return;
        }
        String action = intent.getAction();
        String callerId = intent.getStringExtra("callerId");
        if (ACTION_ANSWER.equals(action)) {
            cancel(getContext());
            emit("answer", callerId);
        } else if (ACTION_OPEN.equals(action)) {
            emit("open", callerId);
        } else {
            return;
        }
        // Consume, so a configuration change / re-delivery does not answer twice.
        intent.setAction(Intent.ACTION_MAIN);
    }

    private void emit(String action, String callerId) {
        JSObject data = new JSObject();
        data.put("action", action);
        if (callerId != null && !callerId.isEmpty()) {
            data.put("callerId", callerId);
        }
        // Retain until JS registers its listener (cold start from the notification).
        notifyListeners("callAction", data, true);
    }

    private static Intent activityIntent(Context ctx, String action, String callerId) {
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setAction(action);
        if (callerId != null) {
            intent.putExtra("callerId", callerId);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return intent;
    }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        for (String oldId : OLD_CHANNEL_IDS) {
            if (nm.getNotificationChannel(oldId) != null) {
                nm.deleteNotificationChannel(oldId);
            }
        }
        if (nm.getNotificationChannel(CHANNEL_ID) != null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "Kiruvchi qo'ng'iroqlar", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Kiruvchi qo'ng'iroq bildirishnomalari");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 800, 600, 800, 600, 800});
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        // The phone's own ringtone (what the user picked in system settings), like Telegram.
        // Fallback to the bundled sound only if the device has no default ringtone.
        // DEFAULT_RINGTONE_URI follows the user's ringtone even if they change it later.
        Uri sound = android.provider.Settings.System.DEFAULT_RINGTONE_URI;
        if (android.media.RingtoneManager.getActualDefaultRingtoneUri(
                ctx, android.media.RingtoneManager.TYPE_RINGTONE) == null) {
            sound = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.incoming_call);
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        channel.setSound(sound, attrs);
        nm.createNotificationChannel(channel);
    }
}
