# ÍléOtaku Mobile

Native Android and iOS app built with Expo SDK 58, React Native 0.88 and TypeScript. Screens use native views, navigation and video playback. The existing Next.js website remains the web application.

Both clients use **the same Firebase project (`ileotaku-17a2d`) and the existing API at `https://ileotaku.com`**. There is no database migration or second account system. The public Firebase client settings and existing IleOtaku logo were read from the deployed website; no service account, signing key or token is included.

See [the native experience review](docs/NATIVE_EXPERIENCE.md) for screen previews, flows and validation limits.

## Run

Use Node 22.13+ (Node 22 LTS is used in CI).

```sh
npm ci
npx expo start
```

Choose Android or iOS. Use an Expo development build for device work. `npx expo start --web` is useful for layout review; the production website is maintained separately. Public chapter APIs are intended for native clients; cross-origin browser previews may need a local proxy.

Optional `.env.local` values can override the public client settings in `config/firebase.public.json`. Releases validate that the Firebase project and API origin still match the website. Copy `.env.example` only when overrides or an EAS project ID are needed.

## Native experience

- Persistent email/password and username login; signup with an atomic username reservation, age field and email verification; password reset.
- Real-time profile updates, editable name/username/bio and safe creator activation through the existing authenticated API.
- Swipeable cover spotlights with depth, genre/format filters, newest/most-read sorting, a surprise-me pick and search within the paginated catalogue. A continue-reading shelf uses the same saved progress as the web.
- Book details and metadata-only chapter listings from the website’s server API.
- Native prose and image readers with focus mode, chapter navigation, night/sepia/paper themes, adjustable type and spacing, and per-account device bookmarks. Existing paid unlocks and eligible membership are checked by the same server; mobile never fetches chapter collections directly.
- Shared reading list and chapter/paragraph progress in `users/{uid}`. Variable-height readers restore the saved paragraph with bounded retries. Library shelves derive Reading/Unread/Finished from existing progress, with search, last-read/title sorting and hold-to-remove saves.
- Vertical For you and Following feeds use the web reach policy. Native video supports play/pause, seeking, mute and double-tap likes with a heart burst. Swipe through image galleries, expand captions and share through the system sheet. Playback stops on tab changes, backgrounding, comments and the tour.
- Native comments/replies and comment likes/removal share the web collections. Text and engagement counters commit in a transaction. Public profiles link to published works, follow/unfollow, blocking and native unblock controls in Preferences. Saved moments re-read original posts so old snapshots cannot resurrect removed/restricted posts.
- Spring press feedback, animated tab icons and entrances, optional haptics, device preferences, reduced-motion support and an autoplay toggle. System reduced motion is always respected. Only the four font weights in use ship in the bundle.
- Skippable first-guest/recent-signup onboarding, remembered per account/device and replayable from Profile.
- Native verification checklist and application using PR #32’s API contract. Merge/deploy #32 and its Firestore rules before testing new creator workflows.
- Error/retry states, request cancellation/deadlines, and a release workflow for a signed APK/AAB.

These are the first native flows, not full website parity. Native DMs/calls, clip editing/publishing, push delivery, social login, account deletion and offline reading remain for subsequent slices. Creator Studio and support currently open the existing website in the system browser. No WebView embeds the website as the app.

## Shared backend contract

See [SHARED_BACKEND.md](SHARED_BACKEND.md). Firestore rules and privileged business logic stay in `IleOtaku/Ileotaku`. Never deploy another copy of its rules from this repo. A Super Admin downgrade, a verification review, a library change or an existing content entitlement applies to both clients.

## Validate

```sh
npm run check
npx expo install --check
npx expo-doctor
npm run bundle:android
npm run bundle:ios
```

`check` runs TypeScript, ESLint and behavioral tests for credential destinations, refresh/replay policy, persistent auth, signup completion races, visibility/age filters, onboarding windows, shared reach rules, preference validation, completion/restore boundaries, library derivation, account-switch isolation, stale pagination and transactional comment writes.

Android and iOS **JavaScript/Hermes bundles** have been generated locally. This is not an APK/IPA or device test. Authenticated end-to-end syncing and signed native binaries still need device QA and the Expo build account. No test creates production accounts or writes production content.

## First signed build

1. Clone the private repository `IleOtaku/ileotaku-mobile` and run `npm ci`.
2. Sign in to the intended Expo account and run `npx eas-cli@latest init`. Keep the resulting EAS project in `EAS_PROJECT_ID` (an environment variable or local `.env.local`). This creates an Expo build project, **not a Firebase database**.
3. Configure the public client values in EAS only if overriding the committed defaults. Add `EAS_PROJECT_ID` to the preview/production EAS environment. Configure Android signing interactively with `npx eas-cli@latest credentials --platform android`.
4. Run `npx eas-cli@latest build --platform android --profile preview` for an installable APK. `production` creates an AAB for Play. EAS manages signing remotely; no Android Studio installation is needed.
5. For GitHub’s manual **Android signed build** workflow, add repository/environment variable `EAS_PROJECT_ID` and secret `EXPO_TOKEN`. It performs checks, validates the shared backend and queues the chosen build. It never submits to a store automatically.

The application identifiers are `com.ileotaku.mobile` for Android and iOS. Universal website links are not claimed yet: publish Android `assetlinks.json` and Apple association files in the website repo only after signing identities are established. Custom `ileotaku://` routes are configured now.
