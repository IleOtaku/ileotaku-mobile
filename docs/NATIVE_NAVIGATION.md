# Worlds · v0.4

The permanent bottom tab bar is replaced by a single floating **Worlds** launcher. It opens a full-screen native switcher with distinct Discover, Watch, Library and You spaces, plus direct Clip Studio and Preferences shortcuts. The navigator retains screen state and history underneath this custom interface.

![Worlds switcher layout preview](screens/worlds.png)

These are phone-size layout previews using sample content and isolated data adapters. The app renders React Native views; the website is not embedded in a WebView. The previews do not establish physical-device behavior.

## Interaction

- The launcher sits above the system gesture inset and hides while the keyboard is open. Scrollable collections have room at the end to clear it.
- Selecting a world switches the existing screen instead of creating another screen instance. Selecting the active world closes the switcher. The current world has a visible checkmark and an accessible selected state.
- Native back, Close, app backgrounding and route blur close the switcher. Hardware-back history remains with the navigator.
- Feed media pauses while Worlds is open and resumes according to the viewer’s autoplay/play-pause choice. Leaving Watch still pauses playback. The feed fills the screen, with filters over the media and seeking controls clear of the system gesture area.
- Root screens have no permanent navigation strip. Discovery starts with its own content composition. Secondary screens use an icon-only back affordance; their titles belong to their content. The reader retains its own focus-mode controls.
- Modal fades and staggered entrances respect reduced-motion settings. Cards, shortcuts, close and back controls have explicit accessibility labels.

## Validation

Three component behavior tests exercise SDK route-key navigation, prevented selections, active-screen dismissal, native-back handling, keyboard visibility, background/blur cleanup, reduced motion and shortcuts. They run alongside the existing 28 behavior tests.

The isolated UI review exercises all four destinations, retained screen state, icon-only stack navigation, Studio/Preferences shortcuts, feed playback during switcher visibility and reachable controls at 320 × 640. Existing reader/library/social flows are rechecked through the new navigation. TypeScript, lint and Android/iOS bundles remain required. Device safe areas, hardware-back transitions and TalkBack/VoiceOver should be checked on the first signed build.

No Firebase rules, indexes, data migration or new native dependency are introduced. Signing setup is still described in [INSTALL_ANDROID.md](INSTALL_ANDROID.md).
