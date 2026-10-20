# Mobile 0.10.0 — eye launch, reading parity and direct Android downloads

The owner paused stores on October 20. Use the new `release` APK profile, which inherits preview's existing Firebase environment and keystore. The default Android workflow now offers only direct APK profiles. Stores are dormant. The companion web download page and authenticated EAS BUILD callback replace PWA installation; once connected, completed direct builds publish automatically. See `docs/INSTALL_ANDROID.md` and web `docs/ANDROID_DOWNLOADS.md`.

Source branch: `codex/eye-parity-store-20261020`, PR https://github.com/IleOtaku/ileotaku-mobile/pull/12. Mobile 0.9.0 is merged; the owner reported it working apart from active All-filter visibility. This pass needs a new native build because it adds splash-screen and Apple-authentication modules.

## Verified

- TypeScript and lint pass. The complete suite has **109 passing tests, zero failures and one existing skipped R8 test** (external `WEBRTC_AAR`/`R8_JAR` inputs unavailable).
- Launch tests cover layout-before-native-hide, finite exit, reduced motion, stalled resources and background exit. The shared selected chip retains its label and intrinsic sizing for every accent. The eye SVG's open frame was rendered and inspected; this is a design preview, not physical-phone acceptance or a store screenshot.
- Collection tests apply reorder operations to fresh state and preserve concurrent additions. Store distributions reject card and coin checkout before network/browser calls. Reading measurements pause in the background, do not overwrite a newer device's activity on exit, and never write protected reward fields.
- A live test on two disposable accounts verified collection create/edit/order, private access denial, public visibility, follow/unfollow, history write/read/clear and reading activity. Both Auth accounts and every Firestore fixture were removed. The test exposed a forbidden client streak write; it was removed without weakening reward rules.
- Clean Android prebuild and native camera/microphone permission validation pass. iOS native prebuild passes. Android/iOS Hermes exports pass; both final production-profile exports also pass. Production manifest resolves to version `0.10.0`, `distribution: store`, and package/bundle ID `com.ileotaku.mobile`.
- The companion web deletion flow (#37) and direct APK/PWA-retirement change (#38) are merged and deployed. The whole-app Vercel branch and main builds passed. Live `https://www.ileotaku.com/download-app` and `/delete-account` now return 200; the PWA manifest returns 404 and `/sw.js` has no fetch handler. All 15 web server/migration checks and strict targeted TypeScript pass. No Firestore rule/index migration is required for native reading or the server-owned release record. The first signed release and the one-time EAS callback connection remain pending; the public page honestly shows preparation until a real completed APK publishes.

## Signed-build and phone acceptance

No new signed APK, AAB or iOS archive is claimed. EAS is not authenticated from this session. Build this source branch from the existing Expo project, Android, profile `release` (or `preview`), empty base directory. Keep the established Android keystore so this can update the owner's existing app.

Check all All/genre filter labels, fresh launch and Settings replay, system reduced motion, backgrounding during launch, cold start with slow network, full-size accessibility text, public/private collections across two accounts, history/time tracking, reports and feedback, and request/cancel deletion. Repeat voice-note, calls, push and gallery acceptance because this is a new native binary. Test Apple sign-in/linking/revocation on a real iPhone only after the actual provider configuration exists.

## Store release gates

Neither developer account exists yet. `docs/STORE_RELEASE.md` contains account/build/upload steps, `store/` contains copy and a data inventory, and `docs/WEB_MOBILE_PARITY.md` records the remaining web gaps. Apple/Google billing is not implemented; store builds are consumption-only and require a business-model review before paid release. Account deletion is a real request processed manually within 30 days; adopt and test the staff erasure/confirmation process before store submission. Screenshots, review access, required Play testing and store approval are still pending.
