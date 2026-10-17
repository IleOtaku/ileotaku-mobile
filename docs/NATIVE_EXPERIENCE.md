# Native experience · v0.2

This pass gives the native client a reading room, a social feed and useful motion while keeping the web account, published catalogue and database.

## Visual review

These screenshots come from a phone-size local layout preview with isolated sample books and accounts. Sample data, artwork and test adapters do not ship in the app. They are not screenshots of a signed Android/iOS build.

| Discovery | Reading room | Conversation |
| --- | --- | --- |
| ![Swipeable discovery spotlight](screens/explore.png) | ![Sepia reader with appearance controls](screens/reader-appearance.png) | ![Native feed comments and replies](screens/comments.png) |

## Try the flows

- Explore: swipe spotlights, filter a genre or format, change sorting, search loaded titles, or let the app pick a title. Saved reading progress appears in Continue reading.
- Library: use Reading, Unread or Finished; search and sort the saved collection. Hold a cover to remove a save. The bookmark icon opens saved feed moments.
- Reader: continue a book to restore its paragraph. Open Aa for colors, type and spacing; use focus mode, the chapter list and the bookmark button. Appearance and chapter bookmarks stay on this device; account reading progress syncs with the website.
- Feed: switch between For you and Following, swipe image galleries, expand captions and use comments/replies. A single clip tap pauses; a double tap likes without toggling pause. Open a creator from a post or comment, follow them and find their work. Saved moments recheck the original post before displaying it.
- Preferences: reduce motion, turn haptics off or disable clip autoplay. Manage and unblock accounts here. Block changes reload the feed so visibility is rechecked in both directions. System reduced motion always takes priority. A tour remains available for first guests, recent signups and replay from Profile.

## Verification

| Check | Result |
| --- | --- |
| TypeScript and ESLint | Pass |
| Behavioral tests | 17 pass; includes account-switch isolation, delayed requests, reader boundaries, comments, saved-post filtering and Following reach |
| Expo dependency validation / doctor | Compatible; 20/20 checks |
| Android and iOS Hermes export | Pass; approximately 5.8 MB JS bundle per platform |
| Android CNG prebuild | Pass; also added to CI |
| Local UI preview | No JavaScript errors; discovery, library search, paragraph restore/save, appearance/bookmarks/focus/chapter navigation, comments, saved moments, single/double clip taps and preference persistence exercised |

The local UI review uses test adapters and cannot establish real account synchronization, Firestore-rule behavior or performance on a physical phone. No test creates production accounts or publishes production content. Authenticated device QA and the signed APK/IPA remain necessary; see the EAS setup in the README.

Native clip editing/publishing, push delivery, DMs/calls, social login, account deletion and offline reading remain outside this release. Existing creator publishing stays in the web Creator Studio.
