# ÍléOtaku Mobile

Native Android and iOS app built with Expo SDK 58, React Native 0.88 and TypeScript. Screens use native views, navigation and video playback. The existing Next.js website remains the web application.

Both clients use **the same Firebase project (`ileotaku-17a2d`) and the existing API at `https://ileotaku.com`**. There is no database migration or second account system. The public Firebase client settings and existing IleOtaku logo were read from the deployed website; no service account, signing key or token is included.

See [the native experience review](docs/NATIVE_EXPERIENCE.md) for screen previews, flows and validation limits.

For a phone install, follow [Install on Android](docs/INSTALL_ANDROID.md). The preview profile makes a standalone signed APK; Expo project/signing setup is required before its first build.

## Run

Use **Node 24 LTS, at least 24.12.0**. Firebase's Node requirement is higher than Expo's minimum. The repository pins Node 24.20.0 in `.nvmrc`, GitHub Actions and all EAS build profiles. If you use nvm, run `nvm install` and `nvm use` in this folder before installing packages.

```sh
npm ci
npx expo start
```

Choose Android or iOS. Use an Expo development build for device work. `npx expo start --web` is useful for layout review; the production website is maintained separately. Public chapter APIs are intended for native clients; cross-origin browser previews may need a local proxy.

Optional `.env.local` values can override the public client settings in `config/firebase.public.json`. Releases validate that the Firebase project and API origin still match the website. Copy `.env.example` only when overrides or an EAS project ID are needed.

## Native experience

- Custom [Worlds navigation](docs/NATIVE_NAVIGATION.md): a floating launcher and full-screen native switcher replace the permanent tab bar. Screens retain their state/history, the feed fills the screen and pauses under the switcher, and secondary pages use an icon-only back control.
- Native Google sign-in and optional Google linking on the existing account ([signing registration](docs/GOOGLE_SIGN_IN.md)); persistent email/password and username login; signup with an atomic username reservation, age field and email verification; password reset.
- Real-time profile updates, editable name/username/bio and safe creator activation through the existing authenticated API.
- Swipeable cover spotlights with depth, genre/format filters, newest/most-read sorting, a surprise-me pick and accent-insensitive search across the complete catalogue, with title relevance and virtualized result pages. A continue-reading shelf uses the same saved progress as the web.
- Book details and metadata-only chapter listings from the website’s server API.
- Native prose and image readers with focus mode, chapter navigation, night/sepia/paper themes, adjustable type and spacing, and per-account device bookmarks. Existing paid unlocks and eligible membership are checked by the same server; mobile never fetches chapter collections directly.
- Shared reading list and chapter/paragraph progress in `users/{uid}`. Variable-height readers restore the saved paragraph with bounded retries. Library shelves derive Reading/Unread/Finished from existing progress, with search, last-read/title sorting and hold-to-remove saves.
- Vertical For you and Following feeds use the web reach policy. Native video supports play/pause, seeking, mute and double-tap likes with a heart burst. Swipe through image galleries, expand captions and share through the system sheet. Playback stops on tab changes, backgrounding, comments and the tour.
- Native comments/replies and comment likes/removal share the web collections. Text and engagement counters commit in a transaction. Public profiles link to published works, follow/unfollow, blocking and native unblock controls in Preferences. Saved moments re-read original posts so old snapshots cannot resurrect removed/restricted posts.
- Native [Clip Studio](docs/CLIP_STUDIO.md): gallery/Files imports, local preview, trim, centred aspect crop, cover frame, audio controls, captions/editor credits, account-scoped device drafts, real MP4 preparation, system sharing and retry-safe shared-feed publishing.
- Spring press feedback, staggered entrances, optional haptics, device preferences, reduced-motion support and an autoplay toggle. System reduced motion is always respected. Only the four font weights in use ship in the bundle.
- Skippable first-guest/recent-signup onboarding, remembered per account/device and replayable from Profile.
- Native verification checklist and application using the web API introduced in merged PR #32. Its web deployment and Firestore rules must be deployed together before testing creator workflows.
- Error/retry states, request cancellation/deadlines, and a release workflow for a signed APK/AAB.

The 0.6.0 [native social release](docs/NATIVE_SOCIAL.md) adds native DMs/circles, animated emoji, private media, a full writing room, richer feed tools, role-aware staff controls and consistent verification badges. Version **0.7.0** adds [the communications sprint](docs/COMMUNICATIONS_SPRINT.md): hold/lock voice capture, direct audio/video calls, circle audio, call history, shared-message media, online presence and stories. Native push registration and delivery are integrated; delivery requires the platform credentials described in the release notes. The [native screening room and Animation Studio](docs/NATIVE_ANIMATION.md) connect animation playback, series/episode uploads, review and rights reports. Both clients share the existing accounts, messages, content and permissions. Store billing, Apple sign-in, offline reading, closed-app native call controls and other listed gaps remain. Support/legal pages open in the system browser.

The website’s original manga-eye favicon appears in the Worlds launcher, switcher, Discover greeting, sign-in, onboarding, loading states and profile footer.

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

`check` runs TypeScript, ESLint and behavioral tests for authentication, visibility, onboarding, reach, preferences, reading/library boundaries, account isolation, comments, native studio media/draft/publish handling and custom navigation behavior.

Android and iOS **JavaScript/Hermes bundles** have been generated locally. This is not an APK/IPA or device test. Authenticated end-to-end syncing and signed native binaries still need device QA and the Expo build account. No test creates production accounts or writes production content.

## First signed build

See [the complete setup and phone installation guide](docs/INSTALL_ANDROID.md). The existing Expo project's public ID is saved in `config/eas.public.json`. After `npx eas-cli@latest login`, run `npm run build:preview`. EAS handles Android signing interactively for the first build. Future GitHub builds use the saved public project ID and the `EXPO_TOKEN` secret; their run summaries show the completed APK download link. Production builds create an AAB for Play.

The application identifiers are `com.ileotaku.mobile` for Android and iOS. Universal website links are not claimed yet: publish Android `assetlinks.json` and Apple association files in the website repo only after signing identities are established. Custom `ileotaku://` routes are configured now.

