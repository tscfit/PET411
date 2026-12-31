/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const versionName = pkg.version || '1.0.0';
const versionCode = Number(process.env.RUN_NUMBER || '1');

const androidMain = path.join('android', 'app', 'src', 'main');
const resDir = path.join(androidMain, 'res');
const javaPkgDir = path.join(androidMain, 'java', 'com', 'pet411', 'app');

fs.mkdirSync(path.join(resDir, 'xml'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'drawable'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'layout'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'values'), { recursive: true });
fs.mkdirSync(javaPkgDir, { recursive: true });

// 1. Strict HTTPS-only network_security_config.xml
fs.writeFileSync(
  path.join(resDir, 'xml', 'network_security_config.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`,
  'utf8',
);

// 2. Native Android Home Screen Widget drawables, layout & metadata
fs.writeFileSync(
  path.join(resDir, 'drawable', 'pet411_widget_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#111111" />
    <stroke android:width="2dp" android:color="#FACC15" />
    <corners android:radius="20dp" />
</shape>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'drawable', 'pet411_widget_pill.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FACC15" />
    <corners android:radius="12dp" />
</shape>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'layout', 'pet411_widget.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/pet411_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/pet411_widget_bg"
    android:orientation="vertical"
    android:padding="14dp"
    android:gravity="center_vertical">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <ImageView
            android:id="@+id/pet411_widget_icon"
            android:layout_width="34dp"
            android:layout_height="34dp"
            android:src="@mipmap/ic_launcher"
            android:contentDescription="PET411" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:layout_marginStart="10dp"
            android:orientation="vertical">

            <TextView
                android:id="@+id/pet411_widget_title"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="PET411 Pet Care"
                android:textColor="#FFFFFF"
                android:textSize="15sp"
                android:textStyle="bold"
                android:maxLines="1"
                android:ellipsize="end" />

            <TextView
                android:id="@+id/pet411_widget_subtitle"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text="Daily feeding, care &amp; reminders"
                android:textColor="#FACC15"
                android:textSize="11sp"
                android:textStyle="bold"
                android:maxLines="1"
                android:ellipsize="end" />
        </LinearLayout>

        <TextView
            android:id="@+id/pet411_widget_cta"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/pet411_widget_pill"
            android:paddingLeft="12dp"
            android:paddingRight="12dp"
            android:paddingTop="6dp"
            android:paddingBottom="6dp"
            android:text="Open"
            android:textColor="#111111"
            android:textSize="12sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/pet411_widget_next"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:text="Tap to check today's feeding &amp; care checklist"
        android:textColor="#E5E5E5"
        android:textSize="12sp"
        android:maxLines="2"
        android:ellipsize="end" />
</LinearLayout>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'xml', 'pet411_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/pet411_widget_description"
    android:initialLayout="@layout/pet411_widget"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`,
  'utf8',
);

// Ensure strings.xml contains the widget description
const stringsPath = path.join(resDir, 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  if (!stringsXml.includes('pet411_widget_description')) {
    stringsXml = stringsXml.replace(
      '</resources>',
      `    <string name="pet411_widget_description">See your active pet, next feeding or care task, and open PET411 in one tap.</string>\n</resources>`,
    );
    fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  }
}

// 3. Native Android AppWidgetProvider + Capacitor bridge plugin + MainActivity registration
fs.writeFileSync(
  path.join(javaPkgDir, 'Pet411WidgetProvider.java'),
  `package com.pet411.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class Pet411WidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "pet411_widget_prefs";
    public static final String KEY_PET_NAME = "petName";
    public static final String KEY_SUBTITLE = "subtitle";
    public static final String KEY_NEXT_CARE = "nextCare";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, Pet411WidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    private static void updateSingleWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String petName = prefs.getString(KEY_PET_NAME, "PET411 Pet Care");
        String subtitle = prefs.getString(KEY_SUBTITLE, "Daily feeding, care & reminders");
        String nextCare = prefs.getString(KEY_NEXT_CARE, "Tap to check today's feeding & care checklist");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.pet411_widget);
        views.setTextViewText(R.id.pet411_widget_title, petName);
        views.setTextViewText(R.id.pet411_widget_subtitle, subtitle);
        views.setTextViewText(R.id.pet411_widget_next, nextCare);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.pet411_widget_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`,
  'utf8',
);

fs.writeFileSync(
  path.join(javaPkgDir, 'Pet411WidgetPlugin.java'),
  `package com.pet411.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Pet411Widget")
public class Pet411WidgetPlugin extends Plugin {
    @PluginMethod
    public void updateWidget(PluginCall call) {
        String petName = call.getString("petName", "PET411 Pet Care");
        String subtitle = call.getString("subtitle", "Daily feeding, care & reminders");
        String nextCare = call.getString("nextCare", "Tap to open PET411");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            Pet411WidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit()
            .putString(Pet411WidgetProvider.KEY_PET_NAME, petName)
            .putString(Pet411WidgetProvider.KEY_SUBTITLE, subtitle)
            .putString(Pet411WidgetProvider.KEY_NEXT_CARE, nextCare)
            .apply();

        Pet411WidgetProvider.refreshAllWidgets(context);
        call.resolve();
    }
}
`,
  'utf8',
);

fs.writeFileSync(
  path.join(javaPkgDir, 'Pet411BiometricPlugin.java'),
  `package com.pet411.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Pet411Biometric")
public class Pet411BiometricPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        Context context = getContext();
        boolean available = false;
        String label = "Fingerprint / Face Unlock";

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager bm = context.getSystemService(BiometricManager.class);
            if (bm != null) {
                int bioOnly = bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
                int bioOrCred = bm.canAuthenticate(
                    BiometricManager.Authenticators.BIOMETRIC_WEAK
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                );
                if (bioOnly == BiometricManager.BIOMETRIC_SUCCESS) {
                    available = true;
                    label = "Fingerprint / Face Unlock";
                } else if (bioOrCred == BiometricManager.BIOMETRIC_SUCCESS) {
                    available = true;
                    label = "Device Screen Lock";
                }
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            KeyguardManager km = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
            available = km != null && km.isDeviceSecure();
            label = "Fingerprint / Device Lock";
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            KeyguardManager km = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
            available = km != null && km.isDeviceSecure();
            label = "Biometrics";
        }

        result.put("available", available);
        result.put("biometryLabel", label);
        call.resolve(result);
    }

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void authenticate(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            call.reject("Biometrics require Android 9 or newer. Use your 4-digit PIN.");
            return;
        }

        String title = call.getString("title", "Unlock PET411");
        String subtitle = call.getString("subtitle", "Verify your identity to open PET411");

        activity.runOnUiThread(() -> {
            try {
                BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
                    .setTitle(title)
                    .setSubtitle(subtitle);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    builder.setAllowedAuthenticators(
                        BiometricManager.Authenticators.BIOMETRIC_WEAK
                            | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                    );
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    builder.setDeviceCredentialAllowed(true);
                } else {
                    builder.setNegativeButton(
                        "Use App PIN",
                        activity.getMainExecutor(),
                        (dialog, which) -> call.reject("Use your 4-digit App PIN.")
                    );
                }

                BiometricPrompt prompt = builder.build();
                CancellationSignal cancellationSignal = new CancellationSignal();
                prompt.authenticate(
                    cancellationSignal,
                    activity.getMainExecutor(),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult authResult) {
                            JSObject res = new JSObject();
                            res.put("authenticated", true);
                            call.resolve(res);
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, CharSequence errString) {
                            call.reject(errString != null ? errString.toString() : "Biometric check cancelled.");
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            // User can retry within the system prompt
                        }
                    }
                );
            } catch (Exception ex) {
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Unable to start biometrics.");
            }
        });
    }
}
`,
  'utf8',
);

fs.writeFileSync(
  path.join(javaPkgDir, 'MainActivity.java'),
  `package com.pet411.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Pet411WidgetPlugin.class);
        registerPlugin(Pet411BiometricPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(Color.parseColor("#111111"));
        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        View content = findViewById(android.R.id.content);
        if (content != null) {
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
`,
  'utf8',
);

// 4. Patch AndroidManifest.xml (permissions, HTTPS-only policy, deep-link callback, Home Screen Widget receiver)
const manifestPath = path.join(androidMain, 'AndroidManifest.xml');
let xml = fs.readFileSync(manifestPath, 'utf8');
const perms = [
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.USE_BIOMETRIC',
];
const toInsert = perms
  .filter((perm) => !xml.includes(perm))
  .map((perm) => `    <uses-permission android:name="${perm}" />`)
  .join('\n');
if (toInsert) {
  xml = xml.replace('<application', `${toInsert}\n\n    <application`);
}
if (!xml.includes('android:networkSecurityConfig')) {
  xml = xml.replace(
    '<application',
    `<application\n        android:networkSecurityConfig="@xml/network_security_config"`,
  );
}
if (!xml.includes('android:scheme="pet411"')) {
  xml = xml.replace(
    '</activity>',
    `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="pet411" android:host="auth-callback" />
            </intent-filter>
        </activity>`,
  );
}
if (!xml.includes('Pet411WidgetProvider')) {
  xml = xml.replace(
    '</application>',
    `        <receiver
            android:name=".Pet411WidgetProvider"
            android:exported="true"
            android:label="PET411 Pet Care">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/pet411_widget_info" />
        </receiver>
    </application>`,
  );
}
fs.writeFileSync(manifestPath, xml, 'utf8');

// 5. Sync versionCode & versionName in android/app/build.gradle
const gradlePath = path.join('android', 'app', 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
fs.writeFileSync(gradlePath, gradle, 'utf8');

console.log(`Configured PET411 Android app (v${versionName} / code ${versionCode}) + Home Screen Widget.`);
