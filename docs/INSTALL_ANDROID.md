# Install ÍléOtaku on Android

The `release` and `preview` profiles produce signed APKs that run by themselves on your phone. App-store distribution is on hold. The public download page is `https://www.ileotaku.com/download-app`. After the one-time EAS BUILD webhook connection in the web repository's `docs/ANDROID_DOWNLOADS.md`, every successful direct Android build updates the website automatically. Failed, development and store builds leave the previous APK intact.

The existing Expo project's public ID is saved in `config/eas.public.json`. Updates must use the same Expo project and its saved Android signing identity. The `release` profile inherits the preview environment, including its existing Firebase file; no Firebase setup needs repeating.

## First build

If you already installed a signed build and the repository is connected to Expo, build the current source from the Expo project's **Builds** page → **Build from GitHub** → select the intended branch, **Android**, **release** (or **preview**). Leave the base directory empty. Download the resulting **.apk** and open it from your phone's Files app.

Version 0.11.0 uses the real favicon at launch, fixes clipped filter rows, sends DMs through an immediate persistent outbox, and adds native book downloads and shared web membership/profile features. Install a new APK to receive the splash asset and app changes. See [device checks](MOBILE_0110_QA.md).

Use a computer with **Node 24 LTS, at least 24.12.0**, and access to this private GitHub repository. Firebase requires Node 24.12.0+, even though Expo's own minimum is lower. `.nvmrc`, GitHub Actions and all EAS build profiles pin Node 24.20.0. No Android Studio is needed.

If you use nvm, run `nvm install` and `nvm use` in the repository folder. Otherwise install [Node 24 LTS](https://nodejs.org/en/download/), reopen Terminal and check `node -v` and `npm -v`.

On macOS, check `sw_vers -productVersion` first: official Node 24 binaries [require macOS 13.5 or newer](https://nodejs.org/en/blog/migrations/v22-to-v24).

```sh
git clone https://github.com/IleOtaku/ileotaku-mobile.git
cd ileotaku-mobile
npm ci
npx eas-cli@latest login
npm run build:release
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

1. Open **https://www.ileotaku.com/download-app** on your Android phone after the release is published.
2. Tap **Download Android app**, download the APK and open it.
3. If Android asks, allow your browser to install this app, then tap **Install**.
4. Open **ÍléOtaku** and sign in with your existing website account.

The APK does not need Expo Go, a development server or a computer after installation. Later updates use this same page: install the new APK over the existing app without uninstalling it. Website publication updates the download file; Android still asks the owner to install the update. Store profiles remain dormant.

## Future builds from GitHub

After the first interactive build has established the project and credentials:

### Expo GitHub App

If the repository is linked in Expo, open the project's **Builds** page → **Build from GitHub**. Select the intended branch, **Android**, and **release** for an installable APK. The existing **preview** profile works too. Leave the base directory empty. The EAS BUILD webhook publishes the completed APK to the website regardless of where the build was started.

Expo's setup guide requires a successful first build from the CLI before GitHub builds. Connecting the repository alone does not establish the Android signing credentials; complete **First build** above first.

### GitHub Actions

1. Commit `config/eas.public.json`, or add the repository/environment variable `EAS_PROJECT_ID`.
2. In GitHub → Settings → Secrets and variables → Actions, add `EXPO_TOKEN` as a secret for the Expo account with project access. Create the token in your Expo account settings; keep it in the secret store.
3. Open Actions → **Android signed build** → Run workflow → choose `release` and the intended branch.
4. Open the successful run’s **Summary** and use **Download the signed APK**.

The workflow checks the app, validates the shared backend, waits for EAS and displays the real artifact link. It does not submit to an app store. Missing setup fails before queuing a build.

## iPhone

Android APKs cannot be installed on iPhone. The iOS code and build configuration are included; distribution to an iPhone requires Apple signing and TestFlight or a registered-device build. Set up the Apple Developer account in EAS before `npx eas-cli@latest build --platform ios --profile production` and TestFlight submission.

## Device acceptance pass

Before wider distribution, verify a cold-start login, website/app library sync, chapter entitlements, native gallery/Files pickers, draft restoration, trim/crop/cover/audio export, upload cancellation and a single shared-feed publish with an authorized test account. Check Android playback and sharing on a physical phone. Bundle and browser checks do not replace this pass.
