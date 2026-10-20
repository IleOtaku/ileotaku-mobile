# Data inventory for store declarations

This source inventory helps the owner complete the store forms; it is not an automatically filed declaration. Confirm deployed service configurations and providers' current SDK disclosures before submission.

| Data / capability | Actual purpose | Destination / persistence |
| --- | --- | --- |
| Email, display name, username, UID, profile photo/bio, declared birth year | Authentication, profile, age restrictions, community identity | Firebase Authentication and Firestore; profile/photo media through Cloudinary |
| Google/Apple identity tokens when chosen | Verify a sign-in / reauthentication | Firebase Authentication; Apple authorization code used transiently for server token revocation on deletion request |
| Library, collections, reading progress/history/activity, saved items | Sync the reader's account across web/mobile | Firestore; privacy controls affect which activity is public |
| Posts, stories, comments, chat text, uploaded images/video/files and voice notes | User-created social content and messaging | Firestore metadata and Cloudinary media; public versus private varies by feature |
| Live microphone/camera stream during an initiated call | Calling | LiveKit/WebRTC; the app has no call-recording feature. Verify the deployed LiveKit provider's own processing and logs |
| Expo push token, platform/device details used at registration, notification preferences | Deliver activity/call/message notifications | Existing native-push service/Firestore, Expo Push Service, FCM/APNs |
| Follow/block lists, reports and feedback | Safety, support and moderation | Firestore; reports/feedback are available to authorized staff |
| Deletion request and status | Verify, queue and audit account erasure | Server-created Firestore request and staff contact task; Apple grant revoked first for Apple accounts |
| Membership/verification/coin entitlement records | Access already associated with an account | Firestore and existing server payment service; production native build does not initiate purchases |
| Error/diagnostic records | Find failures and support app operations | Existing error logger/server logs; review payloads and retention before declaring diagnostics |
| Local preferences, clip drafts, bookmarks and temporary export files | On-device experience and editing | AsyncStorage/app-private files; completed exports may be saved to the user's chosen gallery/share destination |

The native app does not request contacts, precise location, SMS access, advertising ID, or tracking permission. Verify merged manifests and all dependencies on the final binaries. Camera/microphone are requested for actions that use them. Photo picking uses the system picker; saving photos does not request a broad gallery-read permission.

Network requests use HTTPS/WSS services. Server-side access controls, CDN lifetime, provider retention and backups still need operational review. Do not describe all content as end-to-end encrypted: the code does not implement end-to-end encryption.

Account deletion is available to every account as a verified request with a published 30-day processing deadline. The operator must actually remove the account and associated content/media, handle legal retention accurately, and confirm completion. Until that process is staffed and tested, do not submit the deletion declaration as ready.
