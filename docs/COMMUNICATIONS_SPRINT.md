# Communications sprint · 0.7.0

This release extends the native app and the existing IleOtaku backend. It does not introduce a second account system or database. Install a new signed preview APK; the new WebRTC and notification modules cannot be added to an older binary by a JavaScript update.

## Delivered workflows

- Voice notes: hold the composer microphone, slide up to lock, slide left to discard, release to preview. The gold waveform dock supports pause/resume, input selection and a five-minute limit. The attachment menu also offers hands-free recording. Permission prompts, cancellation, short recordings and background interruption have explicit states. Recording and calls own audio exclusively.
- Calls: direct audio/video over the existing Firestore offer/answer and ICE contract, circle audio over the existing LiveKit service, foreground incoming-call UI, mute, device audio routing, camera controls, minimize/return, speaking indicators and call history. Calls preserve blocking and first-reply restrictions. Direct audio interoperates with the website; the current web call UI does not render native video.
- Shared moments: a paginated conversation browser for photos/clips, voice notes, files, kept messages and links. Protected, expired and deleted messages are excluded. Presence uses the shared online-status collection and expires stale sessions.
- Stories: text/photo/video publishing, unread rings, viewer progress and pause controls, private replies, views and owner deletion. Existing free/Platinum media and expiry limits apply. Both clients read the same stories.
- Push: explicit per-device Settings control, Expo device tokens, authenticated server registration, account-switch leases, persisted notification/message proof, category preferences, duplicate suppression, delivery tickets and receipt cleanup. Notification taps open native destinations.

## Service setup

Deploy the companion web changes before testing calls or enabling push. Direct calls use the website's existing TURN configuration. Circle audio requires `LIVEKIT_URL` (or `NEXT_PUBLIC_LIVEKIT_URL`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on the server.

For Android push, add the existing Firebase project's matching Android `google-services.json` as an EAS **file** environment variable named `GOOGLE_SERVICES_JSON` in the preview/production environments. Configure FCM v1 credentials for the same application in EAS. Never commit a service account or signing key. iOS delivery requires Apple signing and APNs credentials. The server optionally accepts `EXPO_ACCESS_TOKEN` when Expo enhanced push security is enabled.

The web repository documents the protected push-receipt worker. Receipt polling also runs on later dispatches; an external schedule is required for cleanup during quiet periods.

## Validation and release limits

Behavioral coverage exercises recorder permission/cancellation/lock/pause/finish, call offer/ICE ordering and cancellation, stale answers, audio ownership, history privacy and story retry limits. The server suite covers authentication, account registration ownership, push proof, preferences, duplicate suppression and retry behavior. Run `npm run check`, both Hermes exports and the generated Android permission check for each release.

A Hermes export is not a signed APK or a two-device call test. Local Gradle verification was blocked while downloading its distribution. Before distributing broadly, build the preview APK in EAS and test on two phones: first-time permission grant/denial; hold/release/lock/pause/discard/send/play; incoming/outgoing/declined/missed audio and video; Bluetooth and speaker; circle join/leave; connection loss; account switching; stories and shared-history privacy; notification taps with the app foregrounded/backgrounded/closed.

Calls currently use in-app incoming controls. Full native CallKit/Android connection-service integration and dependable background call continuation are separate work. Push requires the credentials above; this release does not verify their presence or real device delivery. Native Spotify co-listening, advanced multi-track editing, offline reading, store billing, Apple sign-in and account-deletion parity remain outside this sprint. The app is not at complete website parity.
