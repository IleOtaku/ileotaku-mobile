# Native experience · v0.4

The native client includes a reading room, social feed, Clip Studio and a custom Worlds switcher while keeping the web account, published catalogue and database. No permanent tab bar or website navigation is rendered.

## Visual review

These screenshots come from a phone-size local layout preview with isolated sample books and accounts. Sample data, artwork and test adapters do not ship in the app. They are not screenshots of a signed Android/iOS build.

| Discovery | Reading room | Conversation |
| --- | --- | --- |
| ![Swipeable discovery spotlight](screens/explore.png) | ![Sepia reader with appearance controls](screens/reader-appearance.png) | ![Native feed comments and replies](screens/comments.png) |

| Worlds switcher | Full-screen Watch |
| --- | --- |
| ![Native Worlds switcher](screens/worlds.png) | ![Watch with floating Worlds control](screens/watch.png) |

| Clip Studio | Import and draft |
| --- | --- |
| ![Clip Studio and local drafts](screens/studio.png) | ![Native video import and composer](screens/studio-import.png) |

## Try the flows

- Worlds: tap the floating launcher to switch between Discover, Watch, Library and You. Open Clip Studio or Preferences directly. Close it or press native Back to return to the same screen state. There is no permanent navigation strip. See [Native navigation](NATIVE_NAVIGATION.md).
- Explore: swipe spotlights, filter a genre or format, change sorting, search loaded titles, or let the app pick a title. Saved reading progress appears in Continue reading.
- Library: use Reading, Unread or Finished; search and sort the saved collection. Hold a cover to remove a save. The bookmark icon opens saved feed moments.
- Reader: continue a book to restore its paragraph. Open Aa for colors, type and spacing; use focus mode, the chapter list and the bookmark button. Appearance and chapter bookmarks stay on this device; account reading progress syncs with the website.
- Feed: switch between For you and Following, swipe image galleries, expand captions and use comments/replies. A single clip tap pauses; a double tap likes without toggling pause. Open a creator from a post or comment, follow them and find their work. Saved moments recheck the original post before displaying it.
- Studio: tap the feed’s + button, import an exported video, trim it, choose a cover and crop/audio options, then save and reopen the draft. Finish prepares an actual MP4 for sharing or publishing to the shared feed. See [Clip Studio](CLIP_STUDIO.md) for source handling and limits.
- Preferences: reduce motion, turn haptics off or disable clip autoplay. Manage and unblock accounts here. Block changes reload the feed so visibility is rechecked in both directions. System reduced motion always takes priority. A tour remains available for first guests, recent signups and replay from Profile.

## Verification

| Check | Result |
| --- | --- |
| TypeScript and ESLint | Pass |
| Behavioral tests | 31 pass; account isolation, reading/social/studio handling plus custom route selection, native-back dismissal, keyboard/background behavior, reduced motion and shortcuts |
| Expo dependency validation / doctor | Compatible; 20/20 checks |
| Android and iOS Hermes export | Pass; approximately 6 MB JS bundle per platform |
| Android CNG prebuild | Pass; also added to CI |
| Local UI preview | No JavaScript errors; discovery/reading/library/social/preferences plus studio import, trim/cover, draft restore, crop/audio/editor credit, finished-result invalidation, upload reuse, sharing and publish navigation exercised |
| Media transformation | Read-only demo: requested one-second muted 9:16 cut returned a 1.001-second 270 × 480 MP4 with no audio |

The local UI review uses test adapters and cannot establish real account synchronization, Firestore-rule behavior or performance on a physical phone. No test creates production accounts or publishes production content. Authenticated device QA and the signed APK/IPA remain necessary; see the EAS setup in the README.

Push delivery, DMs/calls, social login, account deletion, offline reading and multi-clip composition remain outside this release. Story publishing stays in the web Creator Studio. For the signed APK, follow [Install on Android](INSTALL_ANDROID.md).
