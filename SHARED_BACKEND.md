# Shared backend and source boundaries

Website: `IleOtaku/Ileotaku`. Baseline for this native slice: PR #32 merge commit `831fd861c6f519134ae115a8cca967ee60b02230` (includes merged PR #31).

| Data/action | Native integration | Shared source |
| --- | --- | --- |
| Login/account identity | Firebase Auth JS SDK with AsyncStorage persistence on native | Existing Firebase project |
| Profiles, reading list/progress | Authenticated Firestore SDK and live profile listener | `users/{uid}` |
| Published catalogue | Paginated read, hide drafts/hidden/adult-only items | `publishedSeries/{id}` |
| Chapter list/content | Bearer token on existing server API | `/api/chapters/content` |
| Username login/availability | Existing server API, no direct email lookup | `/api/auth/username-login`, `/api/auth/username-availability` |
| Username claim | Same atomic handle/profile transaction | `handles/{handleLower}` |
| Feed | Existing eligibility query and reach policy | `creatorFeed/{postId}` |
| Feed saves | Same account-owned saved-post snapshot | `users/{uid}/savedPosts/{postId}` |
| Creator activation | Existing server API checks durable restrictions | `/api/creator/account` |
| Verification | PR #32 checklist/submission API | `/api/verification/application` |
| Staff authority | Remains in website’s authenticated server endpoints | Creator moderation and review APIs |

`src/shared/webTypes.ts`, `feedAlgorithm.ts`, `forYouScore.ts` and `boostConfig.ts` are snapshots of the website’s pure contracts/policies. The sole algorithm adjustment is a TypeScript non-null assertion after a length-guarded splice; behavior is unchanged. Update these snapshots together when changing web policies, or extract a shared private package as both repositories mature.

Public Firebase client settings identify the project and are already shipped in the website bundle. Firebase security rules and authenticated server APIs decide what an account can do. The mobile app never includes `FIREBASE_SERVICE_ACCOUNT`, payment secrets, Cloudinary signing credentials, Expo tokens or app signing keys.

Firebase Auth’s React Native runtime exports `getReactNativePersistence`; its shared browser declaration omits that symbol. The narrowly annotated native-only import in `firebase.native.ts` uses the documented runtime export. Web previews use a separate `firebase.ts` module. Tests verify the persistent initializer and SDK reuse; a native device test must verify restoration across a cold app restart.

The JS SDK keeps authentication between launches. Firestore access still needs a connection; this slice does not claim native Firestore disk persistence or an offline library. Existing image caching belongs to the native image component. Paid chapter content continues to be returned only after server authorization.
