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
            android:text="Tap to check daily feeding &amp; care"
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
      `    <string name="pet411_widget_description">Shows your pet photo, next feeding or care task, and opens PET411 in one tap.</string>\n</resources>`,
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
  path.join(javaPkgDir, 'Pet411PhotoPickerPlugin.java'),
  `package com.pet411.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "Pet411PhotoPicker")
public class Pet411PhotoPickerPlugin extends Plugin {
    private static final int ALBUM_TARGET_BYTES = 52000;
    private static final int PROFILE_TARGET_BYTES = 75000;
    private static final int HARD_MAX_BYTES = 115000;

    @PluginMethod
    public void pickPhotos(PluginCall call) {
        boolean allowMultiple = Boolean.TRUE.equals(call.getBoolean("allowMultiple", false));
        int requestedMax = call.getInt("maxCount", allowMultiple ? 6 : 1);
        int maxCount = Math.max(1, Math.min(8, requestedMax));

        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
            intent.setType("image/*");
            if (allowMultiple && maxCount > 1) {
                int systemMax = MediaStore.getPickImagesMaxLimit();
                int boundedMax = Math.max(2, Math.min(maxCount, systemMax));
                intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, boundedMax);
            }
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                intent = createDocumentPickerIntent(allowMultiple);
            }
        } else {
            intent = createDocumentPickerIntent(allowMultiple);
        }

        try {
            startActivityForResult(call, intent, "handlePickResult");
        } catch (Exception ex) {
            try {
                startActivityForResult(call, createDocumentPickerIntent(allowMultiple), "handlePickResult");
            } catch (Exception fallbackEx) {
                call.reject(
                    fallbackEx.getMessage() != null
                        ? fallbackEx.getMessage()
                        : "Could not open Android photo gallery."
                );
            }
        }
    }

    private Intent createDocumentPickerIntent(boolean allowMultiple) {
        Intent fallback = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        fallback.addCategory(Intent.CATEGORY_OPENABLE);
        fallback.setType("image/*");
        fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (allowMultiple) {
            fallback.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        return fallback;
    }

    @ActivityCallback
    private void handlePickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            cancelled.put("photos", new JSArray());
            call.resolve(cancelled);
            return;
        }

        final boolean fitAlbum = Boolean.TRUE.equals(call.getBoolean("fitAlbum", true));
        Intent data = result.getData();
        List<Uri> uris = new ArrayList<>();
        ClipData clipData = data.getClipData();
        if (clipData != null && clipData.getItemCount() > 0) {
            int count = Math.min(clipData.getItemCount(), 8);
            for (int i = 0; i < count; i++) {
                Uri itemUri = clipData.getItemAt(i).getUri();
                if (itemUri != null) uris.add(itemUri);
            }
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }

        if (uris.isEmpty()) {
            JSObject empty = new JSObject();
            empty.put("cancelled", true);
            empty.put("photos", new JSArray());
            call.resolve(empty);
            return;
        }

        final ContentResolver resolver = getContext().getContentResolver();
        new Thread(() -> {
            JSArray photosArray = new JSArray();
            int index = 1;
            for (Uri uri : uris) {
                try {
                    JSObject encoded = decodeAndCompressUri(resolver, uri, index, fitAlbum);
                    if (encoded != null) {
                        photosArray.put(encoded);
                        index++;
                    }
                } catch (Exception ignored) {
                    // Skip unreadable image and continue with remaining selected photos
                }
            }
            JSObject response = new JSObject();
            response.put("cancelled", false);
            response.put("photos", photosArray);
            call.resolve(response);
        }).start();
    }

    private JSObject decodeAndCompressUri(
        ContentResolver resolver,
        Uri uri,
        int index,
        boolean fitAlbum
    ) throws Exception {
        Bitmap decoded = decodeScaledBitmap(resolver, uri, 640);
        if (decoded == null) return null;

        try {
            int targetBytes = fitAlbum ? ALBUM_TARGET_BYTES : PROFILE_TARGET_BYTES;
            int[] maxDims = fitAlbum
                ? new int[] { 480, 400, 320, 240 }
                : new int[] { 520, 440, 340, 260 };
            int[] qualities = new int[] { 78, 68, 56, 44, 34, 26 };
            byte[] bestBytes = null;

            for (int maxDim : maxDims) {
                Bitmap resized = fitAlbum
                    ? cropSquareToFitAlbum(decoded, maxDim)
                    : scaleDownWithWhiteBackdrop(decoded, maxDim);
                try {
                    for (int q : qualities) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        resized.compress(Bitmap.CompressFormat.JPEG, q, out);
                        byte[] candidate = out.toByteArray();
                        bestBytes = candidate;
                        if (candidate.length > 0 && candidate.length <= targetBytes) {
                            break;
                        }
                    }
                } finally {
                    resized.recycle();
                }
                if (bestBytes != null && bestBytes.length > 0 && bestBytes.length <= targetBytes) {
                    break;
                }
            }

            if (bestBytes == null || bestBytes.length == 0 || bestBytes.length > HARD_MAX_BYTES) {
                return null;
            }

            String base64 = Base64.encodeToString(bestBytes, Base64.NO_WRAP);
            JSObject item = new JSObject();
            item.put("dataUrl", "data:image/jpeg;base64," + base64);
            item.put("mimeType", "image/jpeg");
            item.put("sizeBytes", bestBytes.length);
            item.put("originalBytes", bestBytes.length);
            item.put("name", "pet_photo_" + System.currentTimeMillis() + "_" + index + ".jpg");
            return item;
        } finally {
            decoded.recycle();
        }
    }

    private Bitmap decodeScaledBitmap(ContentResolver resolver, Uri uri, int targetMaxDim) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            ImageDecoder.Source source = ImageDecoder.createSource(resolver, uri);
            return ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int w = info.getSize().getWidth();
                int h = info.getSize().getHeight();
                if (w > 0 && h > 0) {
                    float scale = Math.min(1f, (float) targetMaxDim / Math.max(w, h));
                    int outW = Math.max(1, Math.round(w * scale));
                    int outH = Math.max(1, Math.round(h * scale));
                    decoder.setTargetSize(outW, outH);
                }
            });
        }

        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream boundsStream = resolver.openInputStream(uri)) {
            if (boundsStream == null) return null;
            BitmapFactory.decodeStream(boundsStream, null, bounds);
        }

        int sampleSize = 1;
        int maxSide = Math.max(bounds.outWidth, bounds.outHeight);
        while (maxSide / (sampleSize * 2) >= targetMaxDim) {
            sampleSize *= 2;
        }

        BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
        decodeOpts.inSampleSize = sampleSize;
        try (InputStream decodeStream = resolver.openInputStream(uri)) {
            if (decodeStream == null) return null;
            return BitmapFactory.decodeStream(decodeStream, null, decodeOpts);
        }
    }

    private Bitmap cropSquareToFitAlbum(Bitmap source, int targetSize) {
        int srcW = Math.max(1, source.getWidth());
        int srcH = Math.max(1, source.getHeight());
        int side = Math.min(srcW, srcH);
        int cropX = Math.max(0, (srcW - side) / 2);
        // Slight upper bias (30%) keeps pet ears and faces framed neatly in the album tile
        int cropY = Math.max(0, Math.round((srcH - side) * 0.30f));

        Bitmap cropped = Bitmap.createBitmap(source, cropX, cropY, side, side);
        Bitmap out = Bitmap.createBitmap(targetSize, targetSize, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        canvas.drawColor(Color.WHITE);
        Bitmap scaled = Bitmap.createScaledBitmap(cropped, targetSize, targetSize, true);
        canvas.drawBitmap(scaled, 0f, 0f, null);
        if (scaled != cropped) {
            scaled.recycle();
        }
        if (cropped != source) {
            cropped.recycle();
        }
        return out;
    }

    private Bitmap scaleDownWithWhiteBackdrop(Bitmap source, int maxDim) {
        int srcW = Math.max(1, source.getWidth());
        int srcH = Math.max(1, source.getHeight());
        float scale = Math.min(1f, (float) maxDim / Math.max(srcW, srcH));
        int outW = Math.max(1, Math.round(srcW * scale));
        int outH = Math.max(1, Math.round(srcH * scale));

        Bitmap out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        canvas.drawColor(Color.WHITE);
        Bitmap scaled = Bitmap.createScaledBitmap(source, outW, outH, true);
        canvas.drawBitmap(scaled, 0f, 0f, null);
        if (scaled != source) {
            scaled.recycle();
        }
        return out;
    }
}
`,
  'utf8',
);

fs.writeFileSync(
  path.join(javaPkgDir, 'Pet411YouTubePlugin.java'),
  `package com.pet411.app;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "Pet411YouTube")
public class Pet411YouTubePlugin extends Plugin {
    private static final String DESKTOP_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    private static final Pattern VIDEO_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{11}$");
    private static final Pattern FALLBACK_RENDERER_PATTERN = Pattern.compile(
        "\\"videoRenderer\\":\\\\{\\"videoId\\":\\"([a-zA-Z0-9_-]{11})\\"[\\\\s\\\\S]{0,1400}?\\"title\\":\\\\{\\"runs\\":\\\\[\\\\{\\"text\\":\\"([^\\"\\\\\\\\]*(?:\\\\\\\\.[^\\"\\\\\\\\]*)*)\\"\\\\}"
    );

    @PluginMethod
    public void searchVideos(PluginCall call) {
        final String primaryQuery = call.getString("query", "funny cute pet videos for kids");
        final String fallbackQuery = call.getString("fallbackQuery", "funny cute pet videos for kids");
        Integer maxObj = call.getInt("maxResults", 6);
        final int maxResults = Math.max(1, Math.min(8, maxObj != null ? maxObj : 6));

        new Thread(() -> {
            try {
                JSArray videos = new JSArray();
                Set<String> seenIds = new HashSet<>();

                if (primaryQuery != null && !primaryQuery.trim().isEmpty()) {
                    fetchIntoList(primaryQuery.trim(), maxResults, seenIds, videos);
                }
                if (
                    videos.length() < 3 &&
                    fallbackQuery != null &&
                    !fallbackQuery.trim().isEmpty() &&
                    !fallbackQuery.trim().equalsIgnoreCase(primaryQuery != null ? primaryQuery.trim() : "")
                ) {
                    fetchIntoList(fallbackQuery.trim(), maxResults, seenIds, videos);
                }

                JSObject result = new JSObject();
                result.put("videos", videos);
                call.resolve(result);
            } catch (Exception ex) {
                call.reject(
                    ex.getMessage() != null ? ex.getMessage() : "Could not load YouTube videos right now."
                );
            }
        }).start();
    }

    @PluginMethod
    public void openVideo(PluginCall call) {
        String videoId = call.getString("videoId", "");
        String rawUrl = call.getString("url", "");
        String safeUrl =
            videoId != null && VIDEO_ID_PATTERN.matcher(videoId).matches()
                ? "https://www.youtube.com/watch?v=" + videoId
                : rawUrl;

        if (safeUrl == null || (!safeUrl.startsWith("https://www.youtube.com/") && !safeUrl.startsWith("https://youtu.be/"))) {
            call.reject("Invalid YouTube link.");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject(ex.getMessage() != null ? ex.getMessage() : "Could not open YouTube.");
        }
    }

    private void fetchIntoList(String query, int maxResults, Set<String> seenIds, JSArray out) throws Exception {
        String encoded = URLEncoder.encode(query, "UTF-8");
        // sp=EgIQAQ%253D%253D filters YouTube search strictly to videos (no channels/playlists)
        String searchUrl = "https://www.youtube.com/results?search_query=" + encoded + "&sp=EgIQAQ%253D%253D";
        String html = httpGet(searchUrl);
        if (html == null || html.isEmpty()) return;

        int beforeCount = out.length();
        parseInitialDataJson(html, maxResults, seenIds, out);

        if (out.length() == beforeCount) {
            parseRegexFallback(html, maxResults, seenIds, out);
        }
    }

    private String httpGet(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(12000);
        conn.setReadTimeout(12000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", DESKTOP_UA);
        conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml");

        int status = conn.getResponseCode();
        if (status < 200 || status >= 300) {
            conn.disconnect();
            return "";
        }

        StringBuilder sb = new StringBuilder(131072);
        try (BufferedReader reader = new BufferedReader(
            new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
        )) {
            char[] buf = new char[8192];
            int n;
            while ((n = reader.read(buf)) != -1) {
                sb.append(buf, 0, n);
            }
        } finally {
            conn.disconnect();
        }
        return sb.toString();
    }

    private void parseInitialDataJson(String html, int maxResults, Set<String> seenIds, JSArray out) {
        try {
            String marker = "var ytInitialData = ";
            int start = html.indexOf(marker);
            if (start < 0) return;
            int jsonStart = start + marker.length();
            int end = html.indexOf(";</script>", jsonStart);
            if (end <= jsonStart) return;

            JSONObject root = new JSONObject(html.substring(jsonStart, end));
            JSONObject contents = root.optJSONObject("contents");
            if (contents == null) return;
            JSONObject twoCol = contents.optJSONObject("twoColumnSearchResultsRenderer");
            if (twoCol == null) return;
            JSONObject primary = twoCol.optJSONObject("primaryContents");
            if (primary == null) return;
            JSONObject sectionList = primary.optJSONObject("sectionListRenderer");
            if (sectionList == null) return;
            JSONArray sections = sectionList.optJSONArray("contents");
            if (sections == null) return;

            for (int s = 0; s < sections.length() && out.length() < maxResults; s++) {
                JSONObject secObj = sections.optJSONObject(s);
                if (secObj == null) continue;
                JSONObject itemSec = secObj.optJSONObject("itemSectionRenderer");
                if (itemSec == null) continue;
                JSONArray items = itemSec.optJSONArray("contents");
                if (items == null) continue;

                for (int i = 0; i < items.length() && out.length() < maxResults; i++) {
                    JSONObject entry = items.optJSONObject(i);
                    if (entry == null) continue;
                    JSONObject vr = entry.optJSONObject("videoRenderer");
                    if (vr == null) continue;

                    String videoId = vr.optString("videoId", "").trim();
                    if (!VIDEO_ID_PATTERN.matcher(videoId).matches() || seenIds.contains(videoId)) {
                        continue;
                    }

                    // Skip live broadcasts (no lengthText)
                    JSONObject lengthObj = vr.optJSONObject("lengthText");
                    String duration = lengthObj != null ? lengthObj.optString("simpleText", "").trim() : "";
                    if (duration.isEmpty()) continue;

                    String title = extractText(vr.optJSONObject("title"));
                    if (title.isEmpty()) continue;

                    String channel = extractText(vr.optJSONObject("ownerText"));
                    if (channel.isEmpty()) {
                        channel = extractText(vr.optJSONObject("longBylineText"));
                    }
                    if (channel.isEmpty()) channel = "YouTube";

                    seenIds.add(videoId);
                    JSObject videoObj = new JSObject();
                    videoObj.put("videoId", videoId);
                    videoObj.put("title", title);
                    videoObj.put("channel", channel);
                    videoObj.put("duration", duration);
                    videoObj.put("url", "https://www.youtube.com/watch?v=" + videoId);
                    out.put(videoObj);
                }
            }
        } catch (Exception ignored) {
            // Fall through to regex parser
        }
    }

    private String extractText(JSONObject obj) {
        if (obj == null) return "";
        String simple = obj.optString("simpleText", "").trim();
        if (!simple.isEmpty()) return simple;
        JSONArray runs = obj.optJSONArray("runs");
        if (runs != null && runs.length() > 0) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < runs.length(); i++) {
                JSONObject run = runs.optJSONObject(i);
                if (run != null) {
                    sb.append(run.optString("text", ""));
                }
            }
            return sb.toString().trim();
        }
        return "";
    }

    private void parseRegexFallback(String html, int maxResults, Set<String> seenIds, JSArray out) {
        Matcher m = FALLBACK_RENDERER_PATTERN.matcher(html);
        while (m.find() && out.length() < maxResults) {
            String videoId = m.group(1);
            String rawTitle = m.group(2);
            if (videoId == null || rawTitle == null || seenIds.contains(videoId)) continue;
            String title = unescapeJsonString(rawTitle).trim();
            if (title.isEmpty()) continue;

            seenIds.add(videoId);
            JSObject videoObj = new JSObject();
            videoObj.put("videoId", videoId);
            videoObj.put("title", title);
            videoObj.put("channel", "YouTube");
            videoObj.put("duration", "");
            videoObj.put("url", "https://www.youtube.com/watch?v=" + videoId);
            out.put(videoObj);
        }
    }

    private String unescapeJsonString(String input) {
        return input
            .replace("\\\\u0026", "&")
            .replace("\\\\u003d", "=")
            .replace("\\\\\\"", "\\"")
            .replace("\\\\\\\\", "\\\\");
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
import android.webkit.WebSettings;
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
        registerPlugin(Pet411PhotoPickerPlugin.class);
        registerPlugin(Pet411YouTubePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings webSettings = this.bridge.getWebView().getSettings();
            webSettings.setMediaPlaybackRequiresUserGesture(false);
            webSettings.setDomStorageEnabled(true);
        }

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
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomInset = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottomInset);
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
