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
fs.mkdirSync(path.join(resDir, 'drawable-nodpi'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'layout'), { recursive: true });
fs.mkdirSync(path.join(resDir, 'values'), { recursive: true });
fs.mkdirSync(javaPkgDir, { recursive: true });

// Bundle a cute default pet photo for the widget preview & before first sign-in
const defaultPetPhotoSrc = path.join('src', 'assets', 'images', 'pet_dog_golden_1798691225168.jpg');
const defaultPetPhotoDst = path.join(resDir, 'drawable-nodpi', 'pet411_widget_default_pet.jpg');
if (fs.existsSync(defaultPetPhotoSrc)) {
  fs.copyFileSync(defaultPetPhotoSrc, defaultPetPhotoDst);
}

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

// 2. Cute Photo-First Native Android Home Screen Widget drawables, layout & metadata
fs.writeFileSync(
  path.join(resDir, 'drawable', 'pet411_widget_chip_bg.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#A8111111" />
    <stroke android:width="1dp" android:color="#66FFFFFF" />
    <corners android:radius="999dp" />
</shape>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'drawable', 'pet411_widget_pill.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FACC15" />
    <corners android:radius="999dp" />
</shape>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'layout', 'pet411_widget.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/pet411_widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:padding="2dp">

    <!-- Full-bleed cute pet photo background rendered with rounded corners, soft scrim & accent ring -->
    <ImageView
        android:id="@+id/pet411_widget_bg_photo"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:scaleType="fitXY"
        android:src="@drawable/pet411_widget_default_pet"
        android:contentDescription="Your pet photo" />

    <!-- Top floating translucent PET411 badge & Open pill (keeps pet's cute face clear in center) -->
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_gravity="top"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingLeft="12dp"
        android:paddingRight="12dp"
        android:paddingTop="10dp">

        <LinearLayout
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/pet411_widget_chip_bg"
            android:orientation="horizontal"
            android:gravity="center_vertical"
            android:paddingLeft="6dp"
            android:paddingRight="10dp"
            android:paddingTop="4dp"
            android:paddingBottom="4dp">

            <ImageView
                android:id="@+id/pet411_widget_icon"
                android:layout_width="18dp"
                android:layout_height="18dp"
                android:src="@mipmap/ic_launcher"
                android:contentDescription="PET411" />

            <TextView
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginStart="5dp"
                android:text="PET411"
                android:textColor="#FACC15"
                android:textSize="10sp"
                android:textStyle="bold" />
        </LinearLayout>

        <TextView
            android:layout_width="0dp"
            android:layout_height="1dp"
            android:layout_weight="1" />

        <TextView
            android:id="@+id/pet411_widget_cta"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/pet411_widget_pill"
            android:paddingLeft="11dp"
            android:paddingRight="11dp"
            android:paddingTop="4dp"
            android:paddingBottom="4dp"
            android:text="Open"
            android:textColor="#111111"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <!-- Bottom pet name & next care caption over soft dark gradient scrim -->
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_gravity="bottom"
        android:orientation="vertical"
        android:paddingLeft="14dp"
        android:paddingRight="14dp"
        android:paddingBottom="12dp">

        <TextView
            android:id="@+id/pet411_widget_title"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="PET411 Pet Care"
            android:textColor="#FFFFFF"
            android:textSize="18sp"
            android:textStyle="bold"
            android:shadowColor="#CC000000"
            android:shadowDx="0"
            android:shadowDy="1"
            android:shadowRadius="4"
            android:maxLines="1"
            android:ellipsize="end" />

        <TextView
            android:id="@+id/pet411_widget_subtitle"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Your cute pet companion"
            android:textColor="#FACC15"
            android:textSize="12sp"
            android:textStyle="bold"
            android:shadowColor="#CC000000"
            android:shadowDx="0"
            android:shadowDy="1"
            android:shadowRadius="3"
            android:maxLines="1"
            android:ellipsize="end" />

        <TextView
            android:id="@+id/pet411_widget_next"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:text="Tap to check today's feeding &amp; care"
            android:textColor="#F5F5F5"
            android:textSize="11sp"
            android:shadowColor="#CC000000"
            android:shadowDx="0"
            android:shadowDy="1"
            android:shadowRadius="3"
            android:maxLines="1"
            android:ellipsize="end" />
    </LinearLayout>
</FrameLayout>
`,
  'utf8',
);

fs.writeFileSync(
  path.join(resDir, 'xml', 'pet411_widget_info.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/pet411_widget_description"
    android:initialLayout="@layout/pet411_widget"
    android:previewImage="@drawable/pet411_widget_default_pet"
    android:minWidth="250dp"
    android:minHeight="130dp"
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
      `    <string name="pet411_widget_description">Shows your pet's cute photo, next feeding or care task, and opens PET411 in one tap.</string>\n</resources>`,
    );
    fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  }
}

// 3. Native Android AppWidgetProvider (rounded pet photo card + scrim + gender ring) & Capacitor Plugin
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
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.widget.RemoteViews;
import java.io.File;

public class Pet411WidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "pet411_widget_prefs";
    public static final String KEY_PET_NAME = "petName";
    public static final String KEY_SUBTITLE = "subtitle";
    public static final String KEY_NEXT_CARE = "nextCare";
    public static final String KEY_ACCENT_COLOR = "accentColor";
    public static final String PHOTO_FILE_NAME = "pet411_widget_photo.jpg";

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

    private static Bitmap loadPetPhoto(Context context) {
        File savedPhoto = new File(context.getFilesDir(), PHOTO_FILE_NAME);
        if (savedPhoto.exists() && savedPhoto.length() > 0) {
            Bitmap decoded = BitmapFactory.decodeFile(savedPhoto.getAbsolutePath());
            if (decoded != null) return decoded;
        }
        return BitmapFactory.decodeResource(context.getResources(), R.drawable.pet411_widget_default_pet);
    }

    private static Bitmap renderRoundedPetCard(Bitmap source, int borderColor) {
        final int outW = 560;
        final int outH = 300;
        final float radius = 42f;
        final float borderStroke = 7f;

        Bitmap output = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        RectF cardRect = new RectF(borderStroke / 2f, borderStroke / 2f, outW - borderStroke / 2f, outH - borderStroke / 2f);

        if (source != null && source.getWidth() > 0 && source.getHeight() > 0) {
            float scale = Math.max((float) outW / source.getWidth(), (float) outH / source.getHeight());
            float dx = (outW - source.getWidth() * scale) * 0.5f;
            float dy = (outH - source.getHeight() * scale) * 0.28f;

            Matrix matrix = new Matrix();
            matrix.setScale(scale, scale);
            matrix.postTranslate(dx, dy);

            BitmapShader shader = new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            shader.setLocalMatrix(matrix);

            Paint photoPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            photoPaint.setFilterBitmap(true);
            photoPaint.setShader(shader);
            canvas.drawRoundRect(cardRect, radius, radius, photoPaint);
        } else {
            Paint fallbackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            fallbackPaint.setColor(Color.parseColor("#18181B"));
            canvas.drawRoundRect(cardRect, radius, radius, fallbackPaint);
        }

        // Subtle top vignette + cozy bottom gradient so pet's face stays bright and text stays crisp
        Paint scrimPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        scrimPaint.setShader(new LinearGradient(
            0f,
            0f,
            0f,
            outH,
            new int[] { 0x38000000, 0x00000000, 0x1A000000, 0xD4111111 },
            new float[] { 0f, 0.26f, 0.52f, 1f },
            Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(cardRect, radius, radius, scrimPaint);

        // Cute rounded accent border (soft pink for girl, sky blue for boy, warm yellow default)
        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(borderStroke);
        borderPaint.setColor(borderColor);
        canvas.drawRoundRect(cardRect, radius, radius, borderPaint);

        return output;
    }

    private static void updateSingleWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String petName = prefs.getString(KEY_PET_NAME, "PET411 Pet Care");
        String subtitle = prefs.getString(KEY_SUBTITLE, "Your cute pet companion");
        String nextCare = prefs.getString(KEY_NEXT_CARE, "Tap to check today's feeding & care");
        String accentHex = prefs.getString(KEY_ACCENT_COLOR, "#FACC15");

        int accentColor;
        try {
            accentColor = Color.parseColor(accentHex);
        } catch (IllegalArgumentException ignored) {
            accentColor = Color.parseColor("#FACC15");
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.pet411_widget);
        views.setTextViewText(R.id.pet411_widget_title, petName);
        views.setTextViewText(R.id.pet411_widget_subtitle, subtitle);
        views.setTextColor(R.id.pet411_widget_subtitle, accentColor);
        views.setTextViewText(R.id.pet411_widget_next, nextCare);

        Bitmap rawPhoto = loadPetPhoto(context);
        Bitmap styledCard = renderRoundedPetCard(rawPhoto, accentColor);
        views.setImageViewBitmap(R.id.pet411_widget_bg_photo, styledCard);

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
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

@CapacitorPlugin(name = "Pet411Widget")
public class Pet411WidgetPlugin extends Plugin {
    @PluginMethod
    public void updateWidget(PluginCall call) {
        String petName = call.getString("petName", "PET411 Pet Care");
        String subtitle = call.getString("subtitle", "Your cute pet companion");
        String nextCare = call.getString("nextCare", "Tap to open PET411");
        String accentColor = call.getString("accentColor", "#FACC15");
        String photoBase64 = call.getString("photoBase64", "");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            Pet411WidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit()
            .putString(Pet411WidgetProvider.KEY_PET_NAME, petName)
            .putString(Pet411WidgetProvider.KEY_SUBTITLE, subtitle)
            .putString(Pet411WidgetProvider.KEY_NEXT_CARE, nextCare)
            .putString(Pet411WidgetProvider.KEY_ACCENT_COLOR, accentColor)
            .apply();

        File photoFile = new File(context.getFilesDir(), Pet411WidgetProvider.PHOTO_FILE_NAME);
        if (photoBase64 != null && !photoBase64.isEmpty()) {
            try {
                byte[] bytes = Base64.decode(photoBase64, Base64.DEFAULT);
                Bitmap verified = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (verified != null) {
                    try (FileOutputStream fos = new FileOutputStream(photoFile)) {
                        verified.compress(Bitmap.CompressFormat.JPEG, 86, fos);
                    }
                    verified.recycle();
                }
            } catch (Exception ignored) {
                // Keep existing photo if decode fails
            }
        }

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
