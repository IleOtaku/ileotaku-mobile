# Native social release · 0.6.0

The Android/iOS client uses native React Native views, Expo Router, native video/audio, gesture handling and Reanimated. It keeps the custom Worlds launcher and has no WebView or permanent web-style navigation bar.

## Connected workflows

- Watch: real draggable seeking with elapsed/total time, ±10-second controls, playback speeds (0.5–2×), hold-to-boost, fit/fill, double-tap likes, pause/retry and foreground/focus handling. Dragging the seek bar locks vertical paging; it cannot restart a clip after leaving the screen.
- Feed: full-history post/hashtag/creator search, text/photos/fan art/polls, poll voting through the existing authenticated server transaction, editable captions, saved posts, sharing to conversations, reports, following/blocking and device/account-specific “not interested”. Compose drafts save on device; the original Clip Studio continues to import exported CapCut, Alight Motion, After Effects and other video files for trimming/cropping/cover selection.
- Messages: the web's existing direct and group conversations, searchable inbox, unread counts, archives/mute, full-history message search, pagination, typing, read receipts and the existing first-reply restriction. The native thread has swipe-to-reply, reactions, edit/delete/forward, kept/disappearing messages, private nicknames and Platinum conversation palettes. Circle invitations use the existing web `/invite/[code]` links and can be opened or pasted into the native app.
- Media: preview/caption before sending, photos/clips/files, native AAC voice recording with real waveform sampling and playback speeds, free/owned stickers and rich work/post shares. Older public browser voice recordings are delivered as native-compatible M4A audio; protected/timed voice messages use the secure viewer. View-once photos/videos use the existing authenticated upload/open APIs, with no public-upload fallback. The viewer disables screen capture, closes on background and expires its signed media URLs.
- Emoji: standalone one-to-three-emoji messages animate with a bounce and hearts/sparks. Tap to replay. Animations stop off-screen and respect system reduced motion.
- Activity: native notification inbox, read/delete controls, badge counts and first-party links routed to native destinations when a matching screen exists.
- Creator Studio: submit a prose/comic work with a cover and originality confirmation, inspect work status, create and save private cross-device chapter drafts, import text/Markdown, order comic pages and publish approved works' chapters. Chapter prices follow the web's shared rules, including five free chapters and verified-creator restrictions.
- Staff: role-aware native control room for people, verification applications, reports, work review, published-work suspension/restoration, technical logs/bugs, maintenance requests, server-verified finance and super-admin announcements. Super admins can revert creator/publisher accounts to readers or restore creator access through the existing authenticated API, with a reason. Staff/founder/self accounts are protected from those controls.
- Badges: Founder gold `#d4a843`, Admin platinum `#9ecfef`, Publisher purple `#a855f7`, Creator blue `#3b82f6`, Member white `#ffffff`, with the same hierarchy and expiry behavior as the website. Used on feed cards, comments, profiles, work cards, search, DMs and staff surfaces.
- Animation: native screening room, episode playback, creator project/episode submissions, review status, private previews and staff moderation/report resolution. See [native animation and motion](NATIVE_ANIMATION.md) for the shared API contract and upload behavior.
- Motion: slow Worlds/Discover orbits, fading world changes and native page transitions respect reduced motion and stop when inactive.

The logo remains the actual IleOtaku manga-eye favicon. Settings shows the installed app version to make APK updates easy to verify. The guided tour now explains the new feed controls, messages and writing room.

## Shared write behavior

A message and its conversation preview/unread counters commit in one Firestore transaction. A native retry uses the same draft message ID. Concurrent first-contact openers cannot bypass the first-reply restriction. Reactions transact against the current message rather than replacing a stale reaction list. Starting a direct conversation cannot overwrite a concurrently created thread. Clearing personal history pages through all messages rather than silently stopping at 500.

Presence updating after delivery is best-effort: its failure cannot mark an already-committed message as failed or suppress the recipient notification.

The companion web change applies these write fixes to `lib/dms.ts` and adds behavioral tests to its existing CI. No schema migration, duplicate Firebase project, new account system or separate mobile Firestore-rules deployment is needed. Verification and privileged account changes still run on the web server.

## Verification and limits

Automated checks cover the domain rules, account isolation, message transactions/retries, scrub/pause lifecycle, navigation, upload boundaries and existing native flows. Release validation includes TypeScript, ESLint, Expo dependency checks, Expo Doctor, Android/iOS Hermes exports and the existing full Android native compilation workflow. Tests use mocks and fixtures; they do not create production content or change real accounts.

Full Android arm64 debug compilation passes locally, alongside the Android/iOS Hermes exports and generated microphone-permission check. The hosted Actions jobs are still failing before runner allocation.

Authenticated two-device QA is still required for real upload delivery, voice recording, screen-capture behavior, keyboard/gesture feel, moderation and signed APK installation. A browser layout preview does not substitute for a device test.

This release does **not** claim every website feature is native. Calls and background incoming-call handling, device push registration/delivery, store billing, offline reading, stories, Spotify experiences, account deletion and multi-clip timeline composition still need separate native implementations or service setup. Native notification history is available; that is distinct from closed-app push. View-once uploads depend on the web server's configured private-media credentials. No secret keys are embedded in the app.

Build a new APK after pulling 0.6.0: this release adds native audio/clipboard/crypto/screen-capture modules, so the old APK cannot receive these changes merely by refreshing JavaScript.

