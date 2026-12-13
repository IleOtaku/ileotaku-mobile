# Mobile 0.11.0 — immediate messages and shared Platinum features

This release responds to the installed 0.10.0 feedback. Stores remain paused; use the existing signed Android `release` profile and Expo project.

## Changes

- Launch uses the actual high-resolution favicon with a subtle pulse. The custom illustrated eye/blink assets and Settings replay were removed. Ready content opens immediately; reduced motion skips animation.
- DM composer clears immediately after adding a local pending bubble. A per-account persistent outbox saves text and attachments before sending, retries connection failures, preserves conversation order and stable message IDs, and provides retry/remove for failures. Pending messages also appear in inbox previews. A Firestore local echo cannot prematurely display a sent checkmark.
- Filter rows have their own non-shrinking height. Stories, title, search and filters sit in the inbox's scrollable list header, so short screens cannot squeeze the filters behind the conversation list.
- Web and mobile subscribe to the same `users/{uid}` profile. Mobile follows the web membership policy and hydrates an account-scoped cache for offline reading. A delayed cache cannot overwrite a live Platinum update or appear under another account. Chapter access and payments remain server-validated.
- Platinum members can download individual chapters or whole books into a native offline library. Prose and every comic page are stored on the phone. Chapters commit only when all pages are saved; interrupted transfers keep completed chapters and can be resumed by tapping Download again. Downloads can be removed individually or together. Reading positions persist locally and sync when connected.
- Added HD comic images, shared reader themes, visible Platinum badges, all ten bubble shapes, native rendering of shared gradient palettes, and consistent membership gates for protected media, stories, receipt preferences and account controls.
- Added reading goals, achievements, personal/community progress and leaderboards, server-verified daily rewards, fuller reading statistics, profile visitors/reveal, profile photos, cover photos/styles, and profile propagation to the web.
- Added the shared sticker store, free/coin pack acquisition, saved stickers, and Platinum sticker-pack submission for review. Added creator tipping and referral sharing/redemption using existing server APIs.
- Book pages now show publishing schedules/content notes and link to shared ratings/reviews and discussion. Readers can reply, like, hide spoilers, edit/delete their own comments/reviews, and mark reviews helpful. The same three-reading-history-entry threshold as web is applied to ratings.

## Verified in this workspace

- TypeScript and ESLint pass with no errors or warnings.
- Complete suite: **129 passed, 0 failed, 1 existing skipped R8 integration test**. The skipped test requires external native toolchain inputs.
- Regression coverage includes immediate queue feedback, persistence before transmission, offline restart/retry order, failed-message isolation, uploaded-file reuse, account switches, failed storage, duplicate suppression, inbox pending receipts, partial-download cleanup, corruption repair, age/membership/account gates, matching web membership policy, cache/live profile races, reading-goal idempotency, and preserving web progress.
- Android and iOS Hermes production JavaScript exports pass.
- Clean Android and iOS native prebuilds pass. Android camera/microphone manifest validation and the direct-release configuration check pass. Interrupted local generated image caches were cleared before the successful regeneration.
- The favicon source was visually inspected. Browser installation failed in this environment; no screenshot/emulator/physical-phone acceptance is claimed.
- A new production-backend smoke test did not complete in this environment and is not counted as a pass. Existing 0.10.0 live-backend results remain documented separately.

## Build and phone acceptance

A new signed APK is required. This workspace is signed out of Expo; the owner's existing Mac login can build the published source with `npm run build:release`. Keep the existing Expo project, preview environment, Firebase file and Android keystore. Remote Android versionCode increments automatically. The existing successful-build webhook updates the web APK download after EAS finishes.

Before distributing widely, install over the existing app and check:

1. Cold launch, reduced motion, small screen and increased system text size; every selected All/filter label remains fully visible.
2. Send several texts and a photo with data off, restore data, and restart while messages are pending. Confirm a single copy arrives in order and retry/remove behave correctly.
3. Sign in with an existing web Platinum account, change membership on web, and confirm the live mobile badge/features update. Sign out/in as another account and confirm downloads/queues remain separate.
4. Download prose and a comic, stop halfway, resume, then read from Downloads in airplane mode. Verify pages, reading position and deletion; confirm downloads stop safely when backgrounded.
5. Check shared profile photos/covers/themes, visitor privacy, reading goals, stickers and book discussions across web and mobile. Exercise coin purchases/tipping only with an account/balance intended for that test.
6. Repeat push, voice-note and calling checks on the signed binary.

## Remaining web differences

This is not a claim of complete web parity. Separate Classics/fan-art and reading-activity discovery surfaces, paged reader gestures, Spotify Jam playback, full UI translation, advanced feed soundtrack/upscaling/export/advertising tools, and advanced creator/admin accounting/certificates/transfers remain web capabilities. See `WEB_MOBILE_PARITY.md` for the inventory. Store billing/submission remains paused at the owner's request.
