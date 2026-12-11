package com.chatapp.mobile;

import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        WindowInsetsControllerCompat insetsController = new WindowInsetsControllerCompat(window, window.getDecorView());
        insetsController.setAppearanceLightStatusBars(false);
        insetsController.setAppearanceLightNavigationBars(false);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets statusBarInsets = windowInsets.getInsets(WindowInsetsCompat.Type.statusBars());
                Insets cutoutInsets = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout());
                Insets navBarInsets = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars());
                int topPadding = Math.max(statusBarInsets.top, cutoutInsets.top);
                int bottomPadding = navBarInsets.bottom;
                v.setPadding(0, topPadding, 0, bottomPadding);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
