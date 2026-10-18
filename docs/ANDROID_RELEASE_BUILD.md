# Android release build · 0.7.1

The 0.7.0 signed preview failed at `:app:minifyReleaseWithR8`:

```
Missing class livekit.org.jni_zero.JniZeroJni
(referenced from: void livekit.org.jni_zero.JniZero.setJniClassLoader(java.lang.ClassLoader))
```

`@livekit/react-native-webrtc` 150.1.0 and `@livekit/react-native` 3.1.0 use `io.github.webrtc-sdk:android-prefixed:150.7871.01`. That AAR contains `JniZero` in `libs/shadow-all.jar` and omits the generated `JniZeroJni` bridge. Its consumer keep rules retain all JNI Zero members, including an unused class-loader override that references the omitted bridge.

The exact AAR was inspected: its only references to `setJniClassLoader` are the `JniZero` helper and its `Natives` interface. The native library does not reference that override or the missing bridge. Normal native initialization calls `JniZero.init()`, which selects `JniZero.class.getClassLoader()` when no custom loader was supplied. Neither this app nor the LiveKit native wrappers calls the override.

The Expo SDK 58 `expo-build-properties` plugin appends a single exact-class rule:

```
-dontwarn livekit.org.jni_zero.JniZeroJni
```

The rule survives clean EAS prebuilds through `app.config.ts`. R8 and the existing WebRTC/JNI keep rules remain enabled. Other missing classes still fail the build. Do not broaden the rule to a package-wide suppression. If custom JNI class-loader overrides are introduced, the generated bridge must be supplied or the dependency corrected before that API is used.

The native regression can be run against locally downloaded copies of the AAR and R8:

```sh
WEBRTC_AAR=/absolute/path/to/android-prefixed-150.7871.01.aar \
R8_JAR=/absolute/path/to/r8.jar \
node --test scripts/webrtc-r8.test.cjs
```

It reproduces the original missing-class failure, runs R8 again with the application's actual rule, and invokes the optimized JNI startup method to verify its default class loader and return values. A Java 17+ runtime containing the compiler and jar-tool modules is required. Ordinary test runs skip this regression when the two artifact paths are not supplied.

Release validation also includes source checks, clean Android prebuild, the generated ProGuard rule and permissions, and an EAS signed preview build. A successful build still requires physical-device acceptance for microphone/camera permissions, recording and two-device calls. See [communications acceptance](COMMUNICATIONS_SPRINT.md).
