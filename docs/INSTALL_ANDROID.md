# Install ÍléOtaku on Android

The `preview` build produces a signed APK that runs by itself on your phone. The existing Expo project's public ID is saved in `config/eas.public.json`. The first signed preview build has been produced. Updates must use the same Expo project and its saved Android signing identity.

## First build

If you already installed a signed build and the repository is connected to Expo, you can build **0.7.0 entirely on your phone**: open the Expo project's **Builds** page → **Build from GitHub** → select **main**, **Android**, **preview**. Leave the base directory empty. Download the resulting **.apk** and open it from your phone's Files app. An **.aab** is a Play Store bundle and cannot open Android's package installer.

Version 0.7.0 adds native calling and notification modules, so install a new APK before testing them. Keep the existing Expo project and signing credentials so Android can update the installed app. See [communications configuration and device checks](COMMUNICATIONS_SPRINT.md).

Use a computer with **Node 24 LTS, at least 24.12.0**, and access to this private GitHub repository. Firebase requires Node 24.12.0+, even though Expo's own minimum is lower. `.nvmrc`, GitHub Actions and all EAS build profiles pin Node 24.20.0. No Android Studio is needed.

If you use nvm, run `nvm install` and `nvm use` in the repository folder. Otherwise install [Node 24 LTS](https://nodejs.org/en/download/), reopen Terminal and check `node -v` and `npm -v`.

On macOS, check `sw_vers -productVersion` first: official Node 24 binaries [require macOS 13.5 or newer](https://nodejs.org/en/blog/migrations/v22-to-v24).

```sh
git clone https://github.com/IleOtaku/ileotaku-mobile.git
cd ileotaku-mobile
npm ci
npx eas-cli@latest login
npm run build:preview
```

Sign into the Expo account with access to the existing IleOtaku project. No new `eas init` is needed. The Firebase database stays the same. An existing `EAS_PROJECT_ID` environment override takes priority over the saved ID.

If you downloaded a ZIP instead of cloning, extract it and open Terminal in that extracted folder, then start at `npm ci`. `git pull` only applies to a clone. Allow EAS to initialize Git if prompted.

For this app’s first Android build, let EAS generate and securely store the keystore when prompted. If this application ID has already been distributed, select its existing signing identity. Keep that identity for later updates. The configured Android application ID is `com.ileotaku.mobile`.

For Google sign-in in version 0.5.0, complete the one-time [Google signing registration](GOOGLE_SIGN_IN.md) before testing login. Adding the native sign-in module requires a new APK.

## npm stops with `ECOMPROMISED` / `Lock compromised`

This error can occur while `npx` installs EAS CLI, before Expo login or a build starts. Check that Node 24 and its bundled npm are active with `node -v` and `npm -v`. npm 11.6.3 included a fix for lock-handling failures; npm 11.6.2 predates that fix. The repository's pinned Node version includes a newer npm. After updating Node, run `npm ci` again.

If the lock error persists, try a fresh temporary npm cache in this Terminal session:

```sh
export npm_config_cache="$(mktemp -d -t ileotaku-npm)"
npx --yes eas-cli@latest login
npm run build:preview
```

This retry leaves the existing npm cache, project lockfile and app source in place. The cache override lasts for this Terminal session. See [npm's lock-handling fix](https://github.com/npm/cli/pull/8733) and [npm cache configuration](https://docs.npmjs.com/cli/v11/using-npm/config/#cache).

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
