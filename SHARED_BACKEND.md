# Shared backend and source boundaries

Website: `IleOtaku/Ileotaku`. Shared-contract snapshot: PR #32 head `831fd861c6f519134ae115a8cca967ee60b02230` (includes PR #31), merged to main as `3fcaabe3cab0ccc1dd69160d4b0e67ed12924cc7`. The shared messaging transaction and presence fixes from PR #33 are merged as `943b605461309f0dd420c7af449d0e56c9757572`.

| Data/action | Native integration | Shared source |
| --- | --- | --- |
| Login/account identity | Firebase Auth JS SDK with AsyncStorage persistence on native | Existing Firebase project |
| Profiles, reading list/progress | Authenticated Firestore SDK and live profile listener | `users/{uid}` |
| Published catalogue | Paginated read, hide drafts/hidden/adult-only items | `publishedSeries/{id}` |
| Chapter list/content | Bearer token on existing server API | `/api/chapters/content` |
| Username login/availability | Existing server API, no direct email lookup | `/api/auth/username-login`, `/api/auth/username-availability` |
| Username claim | Same atomic handle/profile transaction | `handles/{handleLower}` |
| Feed | Existing eligibility query and reach policy | `creatorFeed/{postId}` |
| Clip publishing | Transaction reads current profile, writes web-compatible post and score; draft ID prevents duplicates | `creatorFeed/{draftId}` |
| Clip source/render | Existing public unsigned-upload preset and delivery transforms; no second storage backend | Website’s Cloudinary cloud |
| Feed saves | Same account-owned save; originals rechecked before viewing | `users/{uid}/savedPosts/{postId}` |
| Feed comments/replies | Atomic comment + engagement counter/score; live latest 100 | `creatorFeed/{postId}/comments/{commentId}` |
| Follows | Atomic updates to both sides of the existing graph | `users/{uid}.following/followers` |
| Blocking | Same block records, both-direction checks native unblock controls and live own-block filtering | `users/{uid}/blocked/{targetUid}` |
| Creator activation | Existing server API checks durable restrictions | `/api/creator/account` |
| Verification | PR #32 checklist/submission API | `/api/verification/application` |
| Staff authority | Remains in website’s authenticated server endpoints | Creator moderation and review APIs |
| Animation catalogue / playback | Approved series/episodes through existing public APIs; native hosted-video player and official external links | `/api/animation`, `/api/animation/episodes` |
| Animation Studio / staff review | Existing bearer-authenticated series, episode, review and rights-report APIs; existing Cloudinary upload folder and server asset verifier | `/api/animation`, `/api/animation/episodes`, `/api/animation/review`, `/api/animation/report` |
| Animation watch receipts | Active playback only; existing server verifies eligibility, elapsed time and monthly deduplication | `/api/animation/watch` |

`src/shared/webTypes.ts`, `feedAlgorithm.ts`, `forYouScore.ts` and `boostConfig.ts` are snapshots of the website’s pure contracts/policies. The sole algorithm adjustment is a TypeScript non-null assertion after a length-guarded splice; behavior is unchanged. Update these snapshots together when changing web policies, or extract a shared private package as both repositories mature.

Public Firebase client settings identify the project and are already shipped in the website bundle. Firebase security rules and authenticated server APIs decide what an account can do. The mobile app never includes `FIREBASE_SERVICE_ACCOUNT`, payment secrets, Cloudinary signing credentials, Expo tokens or app signing keys.

Firebase Auth’s React Native runtime exports `getReactNativePersistence`; its shared browser declaration omits that symbol. The narrowly annotated native-only import in `firebase.native.ts` uses the documented runtime export. Web previews use a separate `firebase.ts` module. Tests verify the persistent initializer and SDK reuse; a native device test must verify restoration across a cold app restart.

The JS SDK keeps authentication between launches. Firestore access still needs a connection; this slice does not claim native Firestore disk persistence or an offline library. Existing image caching belongs to the native image component. Paid chapter content continues to be returned only after server authorization.

Reader appearance, motion, autoplay and haptic preferences are device settings in AsyncStorage. Chapter bookmarks are device-local and scoped to the current account (or guest), work and chapter. These do not create new Firestore fields. Auto-saved paragraph position and percentage remain shared reading progress.

Native clip draft metadata uses per-account AsyncStorage keys; source videos are copied into that account/draft’s document directory. They are separate from web drafts and do not sync across devices. Finishing uploads the source to the existing Cloudinary cloud and renders its trim/crop/audio/cover delivery URLs. Publishing writes only established web feed fields and does not need new indexes, collections, rules or server environment variables. See [Clip Studio](docs/CLIP_STUDIO.md) for media lifecycle and limits.

Following scans the existing chronological feed and filters followed authors, without requiring a new composite index or restricting it to For-you eligibility. Both feed modes use the shared reach/age/visibility policy and both-direction block checks. Own-block changes invalidate feed pages so both directions are rechecked before content returns. An active post listens for engagement and availability changes; comments pause its player. Account/route-scoped loaders hide prior results immediately and reject late responses.

