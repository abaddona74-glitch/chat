package com.chatapp.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Handles the red "decline" button of the incoming call notification without opening the app. */
public class CallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent != null && IncomingCallPlugin.ACTION_DECLINE.equals(intent.getAction())) {
            IncomingCallPlugin.onDecline(context);
        }
    }
}
