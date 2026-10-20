# ÍléOtaku store release preparation — 0.10.0

Source/configuration is prepared. There is no signed store binary or store listing yet, and no store approval is claimed. The owner confirmed on 2026-10-20 that neither developer account exists.

## Owner account steps

1. Register at https://play.google.com/console/signup. Google's published fee is US$25 once. Complete identity and device verification. Choose the real legal account type; do not create an organization account for a business that is not eligible. New personal accounts need at least 12 continuously opted-in closed testers for 14 days before applying for production access.
2. Enrol at https://developer.apple.com/programs/enroll/. The published fee is US$99 per membership year, subject to regional pricing. Individual membership displays the individual's legal seller name; an eligible organization needs legal-entity verification and a D-U-N-S number. Use the account that should legally own ÍléOtaku.
3. Keep `com.ileotaku.mobile` on both stores and the existing Expo project and Android upload keystore. Create the Play app and App Store Connect app record only in the verified owner accounts. Add collaborators through account roles rather than sharing passwords or private keys.

## Deploy the companion first

Web PR #37 is merged on `main` at `58599738a4cf60a0b254a4fcbab68c181286b943`. Its Vercel preview is ready, but the canonical domain still serves 404 for the new deletion page/API. Deploy web **main to Production** using the existing server environment, then verify `/delete-account` returns 200 and an unauthenticated `/api/account/deletion` returns 401 JSON. Do not use a preview host as the mobile API origin. The Vercel plugin is not connected in this session, so production deployment has not been performed here.

## Builds and upload

| Goal | EAS profile | Output / behavior |
| --- | --- | --- |
| Existing sideload beta | `preview` | APK, current direct Paystack/coin checkout |
| Test store behavior | `store-preview` | APK with external/digital checkout disabled |
| Play/App Store release | `production` | Android AAB / signed iOS archive; checkout disabled |

For a phone build from Expo's GitHub integration, select this PR's branch, Android, the appropriate profile and an empty base directory. Keep the existing `GOOGLE_SERVICES_JSON` in preview. Add the matching Firebase Android file to the **production** EAS environment before a store build. An EAS pre-install check rejects a missing file or a file for a different project/package so the Play binary cannot silently lose push configuration. After enabling Play App Signing, register its app-signing SHA-1 in Firebase/Google OAuth; the upload-key fingerprint alone does not identify Play-installed builds. Reuse the package and existing project; do not create a second Firebase backend.

After `npx eas-cli@latest login`, the prepared commands are:

```sh
npm run build:store:android
npm run build:store:ios
npm run submit:android
npm run submit:ios
```

Android submission targets the **internal** track with `releaseStatus: draft`; it does not publish to production. The first Play AAB upload must be made in Play Console before API submissions work. Configure its service account through EAS credentials securely. iOS upload goes to App Store Connect/TestFlight; finish the app record, screenshots, privacy answers and review submission there. EAS will ask for the real App Store Connect app ID/Apple team after the account exists. No placeholder identity or private key is committed.

## Billing gate

`production` and `store-preview` bake `distribution: store` into the manifest. The membership page displays current access only; card purchases, coin purchases and paid chapter unlocks cannot reach their payment APIs from that distribution. Direct-distribution APKs keep the existing payment flow. This avoids shipping an unqualified external digital-purchase link into every storefront.

StoreKit / Google Play Billing, receipt verification, restore purchases and renewal/refund notifications are **not implemented**. The initial store build is consumption-only. Before offering paid digital features in stores, configure real products and implement those systems; do not merely turn Paystack back on. Apple's reader-app exception does not automatically cover every social/personalization feature, so resolve the business-model review before an iOS paid release. No store approval is guaranteed by hiding purchase buttons.

## Apple sign-in gate

Email/password remains available. On iOS store builds, Google sign-in is hidden until Apple sign-in is enabled. Android Google sign-in is retained. The native Apple button uses Apple's official control and nonce-bound Firebase authentication.

After Apple membership is active, enable the Sign in with Apple capability for `com.ileotaku.mobile`, enable Apple in the existing Firebase project's Authentication providers, and configure its Apple team/key credentials there. Set `EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED=1` in EAS only after testing on a real iPhone. For deletion-token revocation, configure the web server's `APPLE_CLIENT_ID` (native bundle ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY` as secrets. These never belong in EXPO_PUBLIC variables or the repository. If web Apple sign-in uses a Services ID, configure that separately as the server secret `APPLE_WEB_CLIENT_ID` so token revocation uses the correct client. Test account linking explicitly; matching email addresses must not silently merge identities.

## Mandatory review/operations gates

- Verify the public privacy, support and https://ileotaku.com/delete-account pages, including signed-out access. Account deletion is a real **manual request**, not immediate erasure. Adopt web `docs/ACCOUNT_DELETION.md`, monitor the staff queue, honour its 30-day deadline and send completion confirmation. Do not answer the store deletion declaration as operational until this is staffed.
- Confirm the support/privacy mailboxes displayed on the website actually receive messages. Review moderation coverage for books, feed, DMs, comments and accounts. All reported and age-restricted content must be handled; do not target the app at under-13s.
- Complete Google Data Safety, Apple App Privacy and content/age-rating forms from `store/data-inventory.md`, reviewing every provider's current behavior. Do not copy a low age rating just because the onboarding minimum is 13.
- Capture genuine screenshots of the signed release on the required phone/tablet displays. The animated vector preview is not a store screenshot. Supply working review access for account-only features without committing credentials.
- Run Play's pre-launch report and the required closed test, then request production access. On iOS test sign-in, microphone, calls, media saving, deletion and reduced-motion launch on a real device before review.

## Primary sources checked 2026-10-20

- https://support.google.com/googleplay/android-developer/answer/6112435
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://support.google.com/googleplay/android-developer/answer/9858738
- https://support.google.com/googleplay/android-developer/answer/13327111
- https://developer.apple.com/programs/enroll/
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
- https://docs.expo.dev/deploy/submit-to-app-stores/
