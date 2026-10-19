# Mobile 0.8.0 verification

## Changes

- Normalize the API origin to `https://www.ileotaku.com`, including legacy environment values. Cross-origin redirects previously dropped bearer authentication for calls, uploads and notification registration.
- Record voice notes with the microphone source, selectable phone/external input, native startup checks, metering and silent-recording rejection. Keep hold, lock, cancel and preview behavior. Settings includes a local microphone/playback check.
- Default feed audio to on; a foreground music-volume increase can unmute a manually muted feed. Inactive videos stay silent, and calls/recording retain audio ownership.
- Bundle the six existing web sounds for messages, outgoing messages, notifications, calls, call end and stories. Use versioned Android notification channels and actionable push errors.
- Add DM bubble shapes, wallpapers, blur, text size, compact spacing, mute durations and reset. Add account privacy, notification categories, reader palettes and Platinum personalization.
- Add server-priced Platinum, coin packs, white verification and chapter unlock flows. Membership is granted only through verified server settlement; cancelling checkout grants nothing.

## Checks completed on 2026-10-19

- TypeScript and ESLint pass.
- All 98 mobile behavioral tests pass, with zero skips. The R8 test uses the real WebRTC AAR and R8 optimizer, reproduces the original missing bridge, and checks the narrow rule and startup. Foreground local notification tests/reminders play their OS sound, while remote events avoid duplicate sounds and stale-account alerts are suppressed.
- Clean Android prebuild and generated microphone/camera permission validation pass. Android resource names use underscores, as required for notification sound resources.
- Android and iOS Hermes exports pass; the final signed Android build is a separate release gate.
- Four backend checkout tests, targeted TypeScript and ESLint pass. Backend PR #35 is deployed successfully; the live public catalog was checked after deployment.
- Two temporary Firebase QA accounts exercised private two-way DMs, the unsolicited-message gate, edit, reactions, read counters, nickname and archive. Authenticated call configuration returns 200 on the canonical origin; malformed notification registration reaches validation instead of failing authentication.

## Release and device acceptance

- Do not merge the mobile release until the signed EAS preview APK succeeds. Verify its package, version and permissions before distributing it.
- No actual payment was charged and no entitlement was granted for QA.
- Real Android microphone capture, Bluetooth routing and two-device call media still need physical-device acceptance. Automated tests and bundle exports do not prove microphone hardware operation.
- Background push requires a matching Android Firebase app configuration in `GOOGLE_SERVICES_JSON` and the Expo FCM credential. The earlier APK lacked its Android Firebase app ID. The local notification sound test can verify OS permission/channel sound independently of remote push registration.
- Offline reading, native Spotify integration, store billing and a background native call service are outside this release. This document does not certify full web feature parity.
