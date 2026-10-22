# Web/mobile parity — 0.11.0

Source audit against web main `8ee9ccf490d1453db2a26a2a42593709d0a97913` and the installed mobile 0.10.0 source `c570896568b39048fa2ca1ff65f9eae24b53fd7a`. This records implemented behavior and explicit remaining differences; physical-device acceptance is separate.

| Area | Native implementation | Remaining web differences |
| --- | --- | --- |
| Launch and filters | Actual favicon with subtle pulse; no minimum intro wait; non-shrinking filter rows and scrolling inbox header | Physical-phone layout acceptance pending |
| Membership | Same live Firebase profile/UID; web-compatible Platinum flags and hourly expiry; offline cache protected against stale/account-switched responses | No separate mobile membership or migration needed; paid chapters retain web server validation |
| Reading | Searchable published catalogue, prose/comic readers, HD toggle, shared premium themes, bookmarks, progress, chapter access, schedules and content notes | Separate Classics catalogue, fan art, paged reader gestures |
| Offline library | Chapter/whole-book downloads, complete local comic images/prose, account isolation, progress/retry/stop, offline reader and removal | Foreground downloads; no OS background transfer service |
| Reading library | Saved books, status/sort/search, continue reading and offline-library entry | — |
| Collections | Create/edit, public/private, add/remove/reorder, share/follow public lists | Drag gestures and public collections displayed on creator profiles |
| History and goals | Shared history/search/date ranges/removal, Platinum time/streak/title summaries, achievements, personal/community challenges and leaderboards, daily reward claim | Following-activity discovery surface; offline reading-goal settlement is not queued |
| Book community | Shared ratings/reviews, helpful votes, discussion/replies/likes, spoiler controls, own edits/deletes | Chapter-scoped discussions and live series chat; native community screen refreshes on demand |
| DMs | Direct/groups, immediate persistent text/media outbox, pending inbox previews, receipts, search, moderation/invites, gallery/forwarding, protected media, wallpapers, ten bubble shapes and gradient palettes | Camera tray and bare-domain URL preview cards |
| Stickers | Shared free/owned/saved packs, store acquisition, Platinum submission/review status | Advanced sticker editing and admin pack-review controls stay on web |
| Profiles | Live web membership, badges/tagline, photos/covers/styles, reading preferences, visitor privacy/reveal, referrals and direct creator tips | Expanded follower/following browsing and public shelf showcase |
| Feed and stories | Feed search, polls/comments/sounds/seeking, clip editing/drafts, story posting/viewing and membership gates | Full soundtrack catalogue, upscale/watermarked export, boosts/advertising; Spotify Jam requires native playback integration |
| Creators and admin | Native prose/comic and animation studios, reviews, roles/moderation, sticker submissions | Full payouts/accounting, certificates, ownership transfers and advanced admin tools |
| Safety and support | Blocking, feed/DM/group/profile/title reports, age gates, feedback, help/legal and deletion request/cancellation | Moderation/erasure operations remain the owner's responsibility |
| Payments | Existing direct-APK Paystack/coin checkout plus server-owned tips, pack purchases and visitor reveal | StoreKit/Play Billing and receipts are not implemented; store work remains paused |
| Languages | Content language metadata and selection | Full interface translation |

`MOBILE_0110_QA.md` details implementation, tests, signed-build status and phone checks. No Firestore membership migration or grant is performed. The existing APK publishing webhook remains the release path.
