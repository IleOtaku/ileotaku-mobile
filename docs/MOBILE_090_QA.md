# Mobile DM sprint 0.9.0

The 0.8.0 APK did not include this sprint. The implementation is tracked in mobile PR #11 and requires a new signed preview APK from `codex/mobile-dm-sprint-20261020`.

## Delivered changes

- Account-scoped Platinum accent selection updates buttons, icons, progress controls, chat defaults and shared UI throughout the native app. It updates live without remounting navigation and returns to gold on an account switch or lost entitlement. The accent is stored on this device for that account.
- Conversation details show the public cover, profile photo, bio, handle, verification, follower counts and genre. Profile pictures in profiles, chat headers, conversation details, the inbox and feed open full-size; a live story offers the story/photo choice.
- Ten bubble styles, universal versus chat-specific controls, saved wallpapers, images/GIFs and silent video wallpapers. GIF picking preserves animation. Moving backgrounds pause while obscured/backgrounded and respect reduced motion. Shared video backgrounds require the companion web change.
- Normal photos/videos/GIFs save through MediaLibrary; files and voice notes use the system save/share sheet. Older Android uses the system sheet. Exports re-read current message permissions and account identity before delivery, reject protected/deleted/expired messages and clean up their temporary file. Gallery album items retain the real message ID.
- View-once, timed, multi-view and daily controls cover new protected photos, videos and voice notes. The server issues expiring URLs and enforces budgets transactionally. The native viewer prevents OS screen capture for controlled content and closes when backgrounded. Older public messages keep their existing limitations.
- Voice playback waits for a loaded source, retries failed loads, and avoids seeking against an unknown duration on the first preview tap. Actual microphone hardware remains a device check.

## Verification and release gates

TypeScript, lint, Android/iOS Hermes export, clean Android prebuild and camera/microphone permission validation are required. The automated mobile suite includes accent account isolation/entitlement changes, fresh-state export restrictions, invalid view choices and voice-preview first play/retry. The unchanged R8 regression requires external `WEBRTC_AAR` and `R8_JAR` inputs and must be reported separately if skipped.

The paired web server tests cover concurrency and every access mode. Companion web PR https://github.com/IleOtaku/Ileotaku/pull/36 was merged at `45657958ac07b9bf6e4a3377a6388a91f0520890` after its Vercel preview succeeded. Verify its production deployment before real protected-media testing. Firebase/Expo push configuration is already working on the user's installed app; retain the existing Expo project, keystore and `GOOGLE_SERVICES_JSON` preview file.

Verified on 2026-10-20: TypeScript and lint pass; the full mobile suite has 101 passing tests, zero failures and one skipped R8 test (external binaries unavailable). All four companion server tests pass, including concurrent budget exhaustion and membership removal during validation. Both Android and iOS Hermes exports, clean Android prebuild and native camera/microphone permission validation pass. The disposable-account live story check passed text and image posting, idempotent retry and the free 24-hour expiry. Its Auth account and Firestore fixtures were removed; one synthetic 1-pixel Cloudinary image remains because unsigned uploads do not return a deletion token.

Local EAS CLI authentication is unavailable, so no signed 0.9.0 APK has been started from this session. The Expo project owner can open https://expo.dev/accounts/ileotaku/projects/ileotaku-mobile, choose Build from GitHub, select branch `codex/mobile-dm-sprint-20261020`, Android, profile `preview`, and leave the base directory empty. Build this branch rather than `main`, which still contains 0.8.0. This sprint adds no new backend environment variables, Firestore migration or push setup.

A signed EAS build, APK package/permission verification, physical-phone voice recording/playback/send, Bluetooth, two-device calls, gallery saving and protected-media interoperability still require acceptance. A JavaScript export is not an APK. Do not merge this release as finished until the signed build succeeds.
