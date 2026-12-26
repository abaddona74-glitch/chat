package com.chatapp.mobile;

import android.content.Context;
import android.text.InputType;
import android.util.AttributeSet;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import androidx.core.view.inputmethod.EditorInfoCompat;
import androidx.core.view.inputmethod.InputConnectionCompat;
import androidx.core.view.inputmethod.InputContentInfoCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.CapacitorWebView;
import com.getcapacitor.PluginHandle;

/** Tells the keyboard that a message field takes pictures, so it offers copied screenshots and GIFs. */
public class ChatWebView extends CapacitorWebView {

    private Bridge bridge;

    public ChatWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    public void setBridge(Bridge bridge) {
        super.setBridge(bridge);
        this.bridge = bridge;
    }

    @Override
    public InputConnection onCreateInputConnection(EditorInfo info) {
        InputConnection connection = super.onCreateInputConnection(info);
        // Only fields of several lines: a name or a password is never a picture.
        if (connection == null || (info.inputType & InputType.TYPE_TEXT_FLAG_MULTI_LINE) == 0) return connection;
        EditorInfoCompat.setContentMimeTypes(info, new String[] { "image/*" });
        return InputConnectionCompat.createWrapper(connection, info, (content, flags, options) -> insert(content, flags));
    }

    private boolean insert(InputContentInfoCompat content, int flags) {
        PluginHandle handle = bridge == null ? null : bridge.getPlugin("ClipboardImage");
        if (handle == null) return false;
        boolean mustAsk = (flags & InputConnectionCompat.INPUT_CONTENT_GRANT_READ_URI_PERMISSION) != 0;
        if (mustAsk) {
            try {
                content.requestPermission();
            } catch (RuntimeException e) {
                return false;
            }
        }
        ((ClipboardImagePlugin) handle.getInstance()).insert(content.getContentUri(), () -> {
            if (mustAsk) content.releasePermission();
        });
        return true;
    }
}
