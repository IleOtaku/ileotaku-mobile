# Web/mobile parity — 0.10.0

Audited against web main `45657958ac07b9bf6e4a3377a6388a91f0520890` and mobile 0.9.0. This is an inventory of source behavior, not a claim that every flow has passed on physical hardware.

| Area | Native implementation | Remaining difference |
| --- | --- | --- |
| Discovery and reading | Full searchable catalogue, prose/comic readers, reader palettes, progress, chapter access | Web's separate public-domain Classics catalogue, offline chapter library, fan art, work discussion/rating and publishing schedule UI |
| Reading library | Saved books, status/sort/search, continue reading | — |
| Collections | **Added:** create, edit, public/private, add/remove/reorder saved titles, share and follow public lists | Drag gestures and public collections on creator profiles; native uses accessible move buttons |
| History | **Added:** shared web history, search, date ranges, remove visits, erase history, Platinum time summaries | Web achievements and monthly/community challenge dashboards |
| Reading activity | **Added:** foreground-only session measurements and shared current-reading heartbeat; pauses on blur/background | A native following-activity feed and fuller reading analytics |
| DMs | Direct/groups, voice/photo/video/file, profiles, stories/photo chooser, read state, search, group moderation, invites, media gallery, forwarding, protected modes, wallpapers and bubble styles | Native camera tray, bare-domain URL preview cards, more advanced emoji/sticker creation tools |
| Feed and stories | Feed search, polls, comments, sounds, seeking, clip editing/drafts, story posting/viewing | Web soundtrack catalogue, upscaling/watermarked export, boosts and advertising tools; Spotify Jam needs a native playback integration |
| Creators and admin | Native prose/comic and animation studios, reviews, account roles and moderation | Full payouts/accounting, certificates, ownership transfers and all advanced web admin tools |
| Safety and support | Blocking, feed/DM/group reporting; **added:** profile/title reports, age-restricted title labels, native feedback to the shared admin inbox, legal/help links | Store submissions still require an active moderation and support operation |
| Account deletion | **Added:** verified in-app and browser request/cancellation, staff queue, Apple-grant revocation path | Deliberately manual erasure with a 30-day deadline; the owner must adopt the documented operation before submission |
| Payments | Existing Paystack and coin checkout retained in direct APK builds; production/store-preview block both at UI and function boundaries | StoreKit/Play Billing and server receipt/renewal validation are not implemented; consumption-only store distribution needs business-model review, especially for Apple's premium non-reading features |
| Languages | Original content language metadata and book selection | Full UI translation remains a web-only capability |
| Store distribution | Production AAB/iOS profiles, internal draft submission, launch assets, listing copy and data inventory | Neither developer account exists yet; account verification, credentials, signed binaries, review screenshots, policy declarations and store approval remain external gates |

## What ships in this pass

The selected All filter uses the same readable, non-shrinking control in discovery, library, messages, animation and new filter rows. The finite animated eye intro replaces the generic loading experience and can be replayed in Settings. Reduced motion is respected; backgrounding or stalled resources cannot hold the launch overlay indefinitely.

Collections and history use the existing Firestore schemas and owner rules. The new account-deletion endpoint uses the existing Firebase Admin service account; no Firestore rule or index migration is required by this pass. Apple sign-in remains opt-in until its real provider credentials are configured. No OAuth IDs or store product IDs are invented.
