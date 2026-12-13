# Mobile 0.12.0 — consistency, creator pages and background notifications

## Delivered source changes

- One shared bubble renderer drives delivered messages, pending messages, live previews and the appearance controls. All ten IDs, 30 solid colors and 20 gradients match the website. Shape tiles show their actual geometry; color swatches show the selected style and contrasting text. Outline/glass palettes include a color strip so colors remain distinguishable.
- DM sends eliminate duplicate/sequential preflight reads and a redundant local disk write. Fresh block/restriction checks remain inside the commit transaction. Three conversations can send independently, preserving each chat's order and stable IDs. The pending clock has a rotating minute hand, with reduced-motion and background guards. No physical-network latency number is claimed.
- Prose and comic creation now have dedicated pages, formatting tools, focus mode, reading previews, durable local image copies, draft recovery and published-chapter editing. Local/cloud conflicts prompt recovery instead of overwriting either version silently. New-work forms also recover device drafts.
- The real favicon now has a warm halo, subtle rings and wordmark. Ready content opens immediately, without an artificial splash delay.
- Added Classics, reading-circle discovery, followers/following lists, public profile collections, chapter discussions, series fan-art tagging/featuring and camera photo/video attachments.
- Android registers its native FCM token. The server sends high-priority notification payloads Android can display without JavaScript running. Existing unread counts no longer suppress every later DM; explicit mutes still apply. Notification events carry exact message IDs and deep links. Device registrations refresh on return to the app, stay registered while it is closed, and retain account-switch protection.
- A self-only, device-scoped test waits 15 seconds on the server after responding. Phone settings expose provider failure/acceptance separately from actual OS presentation. Local sound tests remain clearly labelled.

## Verification

- TypeScript and ESLint passed; 142 tests passed, 0 failed, 1 existing native R8 integration test skipped (external toolchain inputs are unavailable).
- Final Android and iOS Hermes exports passed and contain the new routes/notification flow. Clean native prebuild passed for both platforms.
- Release validation matches the shared Firebase/Expo configuration. Direct Android release and preview builds now reject missing/mismatched Firebase Android configuration, just like store builds.
- Web PR #41 (`2d8384b062f16265c4c0a59ff7fedf51f03abd22`) is deployed in production. Its 18 notification/DM contract tests and strict route/helper typecheck passed locally, and Vercel's production build passed. The live self-test endpoint rejects unauthenticated requests with HTTP 401. GitHub Actions failed before executing any steps on two attempts; no successful Actions run is claimed.
- No physical-device screen recording, measured phone send time, lock-screen push, camera capture or emulator visual acceptance is claimed.

## Release and device checks

Use the existing Expo project, release APK profile, preview environment, Firebase Android file and signing identity. No membership migration, store submission or new payment integration is required. The Expo GitHub build label can initiate the build without the owner's Mac. The existing successful-build webhook updates the website download.

After installing over the existing app, open it once while signed in. In Settings → Notifications, choose **Test notifications with the app closed**, then close the app or lock the phone within 15 seconds. Confirm the alert appears; repeat with another person sending to a chat that already has unread messages. Android Settings → Force stop intentionally blocks notifications until reopening; ordinary backgrounding/Recents dismissal is the target behavior.

Also check: every bubble style/color against web, rapid/offline sends without duplicates, camera photo/video preview, interrupted creator drafts and cross-device conflicts, full-page keyboard/focus layout, existing Platinum entitlements, and the new public discovery surfaces. Provider acceptance alone does not prove the phone displayed a notification.

Remaining web differences are tracked in `WEB_MOBILE_PARITY.md`; this release does not claim complete parity in Spotify playback, full UI translations, advanced editing/accounting/admin tools or store billing.
