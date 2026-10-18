# Google sign-in

Android uses Google's native Credential Manager through `react-native-nitro-google-signin`. The account picker returns an ID token, which Firebase verifies with `signInWithCredential`. Sessions and profiles use the website's existing Firebase project, `ileotaku-17a2d`.

`config/google.public.json` contains the real Web OAuth client ID already used by this project's Google provider. This is a public client identifier. The app requests basic identity only, without offline access or access to Google APIs. Tokens are never logged or stored in app documents.

Existing profiles are preserved. A reader can use **Profile → Connect Google** to link Google to their current Firebase UID, retaining their library, username, role and entitlements. Google credentials that belong to another account are reported without merging or replacing either profile. Cancelling the account picker leaves the current session alone. New Google accounts start with the same reader/free defaults; they choose their username in Profile and can set their birth year in the website’s account settings. Unknown age continues to exclude adult content.

## Android: one-time signing registration

The source is configured, but Google's Android OAuth registration must match the actual signing certificate. A public Expo project UUID is not a signing fingerprint.

1. In the existing Expo project's **Credentials**, view the Android keystore for **`com.ileotaku.mobile`** and copy its **SHA-1 certificate fingerprint**. Alternatively run `npx eas-cli@latest credentials --platform android` from this repository and view the saved credentials. Keep the keystore, passwords and access tokens private; only the fingerprint is needed for registration.
2. In [Firebase project settings](https://console.firebase.google.com/project/ileotaku-17a2d/settings/general), register/select the Android application **`com.ileotaku.mobile`**. Add that SHA-1 fingerprint under the application's fingerprints. Keep **Authentication → Sign-in method → Google** enabled in this same project. If registering a new Android app, finish the Firebase registration so its corresponding Google OAuth Android client exists; verify the package and fingerprint in Google Cloud Credentials.
3. Build the updated source using the existing EAS keystore: `npm run build:preview`. Install the new APK as an update. Test Google sign-in on a physical Android phone with Google Play services.

This app uses the Firebase JavaScript SDK and passes `webClientId` explicitly, so Android does not need a `google-services.json` file or Google Services Gradle plugin for auto-detection. The Google module autolinks. Registration of the package/certificate OAuth client is still required. Do not create another Firebase database, replace the Web client ID with an Android client ID, or generate a different signing key for an update.

When distributing through Google Play, register the **Play App Signing** certificate's SHA-1 too. The upload certificate and installed Play app's certificate can differ. Local development builds likewise need their own debug certificate registered if testing Google.

## iOS

Add a real iOS OAuth client for bundle ID **`com.ileotaku.mobile`** in this same Google project, then set its public client ID in `config/google.public.json` → `iosClientId`. `app.config.ts` enables the package's Expo config plugin with that client's reversed URL scheme, and the native module receives the iOS client ID at configuration time. Rebuild after changing it. No made-up iOS scheme is included; Google buttons remain hidden on iOS until it is configured. Complete this before an iOS distribution build, along with Apple signing.

## Validation

Automated checks cover the native account picker contract, cancellation, Firebase token exchange, account linking, account changes while the picker is open and duplicate requests. These do not verify Google's external package/certificate registration or replace a physical-device Google login with the signed APK.

On-device acceptance: sign in with an existing web Google account and confirm the same UID/saves; cancel the picker; connect Google to an existing password account and confirm unchanged library/role; sign out and choose another Google account. Use approved test accounts. Test both the EAS preview certificate and Play signing certificate before each distribution channel is released.

References: [Expo Google authentication](https://docs.expo.dev/guides/google-authentication/), [native library Expo setup](https://react-native-nitro-google-sign-in.github.io/docs/setup/expo/), [Firebase account linking](https://firebase.google.com/docs/auth/web/account-linking).
