# Install ÍléOtaku on Android

The `preview` build produces a signed APK that runs by itself on your phone. There is no APK attached to this source-code change yet: the Expo build project and Android signing identity need their first setup.

## First build

Use a computer with Node 22.13+ and access to this private GitHub repository. No Android Studio is needed.

```sh
git clone https://github.com/IleOtaku/ileotaku-mobile.git
cd ileotaku-mobile
npm ci
npx eas-cli@latest login
npx eas-cli@latest init
```

Choose the Expo account or organization that should own IleOtaku. This creates/links the build project; the Firebase database stays the same.

If you already created the Expo project and linked its GitHub repository on the Expo website, keep that project. Linking the repository does not save its Project ID in this source code. Skip `eas init` and copy that existing project's ID in the next step.

Copy its **Project ID** from Expo → `ileotaku-mobile` → Settings → General, then run:

```sh
npm run configure:expo -- YOUR_EAS_PROJECT_UUID
npm run build:preview
```

This repository uses a dynamic `app.config.ts`. If `eas init` says it cannot write that file automatically, save the project ID with `configure:expo` above. The command writes only the public project identifier to `config/eas.public.json`; commit that file so future builds use the same project. An existing `EAS_PROJECT_ID` environment override takes priority.

For this app’s first Android build, let EAS generate and securely store the keystore when prompted. If this application ID has already been distributed, select its existing signing identity. Keep that identity for later updates. The configured Android application ID is `com.ileotaku.mobile`.

## Install the finished APK

1. Open the completed EAS build link on your Android phone.
2. Tap **Install**, download the APK and open it.
3. If Android asks, allow your browser to install this app, then tap **Install**.
4. Open **ÍléOtaku** and sign in with your existing website account.

The preview APK does not need Expo Go, a development server or a computer after installation. The `production` profile creates an AAB for Google Play; use `preview` for a direct phone install.

## Future builds from GitHub

After the first interactive build has established the project and credentials:

### Expo GitHub App

If the repository is linked in Expo, open the project's **Builds** page → **Build from GitHub**. Select the intended branch, **Android**, and **preview** for an installable APK. The app lives at the repository root, so leave the base directory empty. The EAS profiles specify build images as required by the [Expo GitHub App setup](https://docs.expo.dev/build/building-from-github/).

Expo's setup guide requires a successful first build from the CLI before GitHub builds. Connecting the repository alone does not establish the Android signing credentials; complete **First build** above first.

### GitHub Actions

1. Commit `config/eas.public.json`, or add the repository/environment variable `EAS_PROJECT_ID`.
2. In GitHub → Settings → Secrets and variables → Actions, add `EXPO_TOKEN` as a secret for the Expo account with project access. Create the token in your Expo account settings; keep it in the secret store.
3. Open Actions → **Android signed build** → Run workflow → choose `preview` and the intended branch.
4. Open the successful run’s **Summary** and use **Download the signed APK**.

The workflow checks the app, validates the shared backend, waits for EAS and displays the real artifact link. It does not submit to an app store. Missing setup fails before queuing a build.

## iPhone

Android APKs cannot be installed on iPhone. The iOS code and build configuration are included; distribution to an iPhone requires Apple signing and TestFlight or a registered-device build. Set up the Apple Developer account in EAS before `npx eas-cli@latest build --platform ios --profile production` and TestFlight submission.

## Device acceptance pass

Before wider distribution, verify a cold-start login, website/app library sync, chapter entitlements, native gallery/Files pickers, draft restoration, trim/crop/cover/audio export, upload cancellation and a single shared-feed publish with an authorized test account. Check Android playback and sharing on a physical phone. Bundle and browser checks do not replace this pass.
