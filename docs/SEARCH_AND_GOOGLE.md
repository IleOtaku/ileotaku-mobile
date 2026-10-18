# Native 0.5.0 review

The catalogue is already complete. Discover previously searched only its first 40 loaded titles, which made older works appear missing. It now loads published-series metadata in document-ID pages until the end, applies the existing visibility and age policy, and searches the complete set. Chapter bodies are not downloaded. Rendering remains virtualized, with 40 results shown at a time; searching, genres and sorting work across all matching titles immediately.

Search ignores accents and punctuation, matches words across titles, creator names/handles, genres, language and descriptions, and puts title matches first. Clearing filters restores the complete catalogue. Account/age changes cancel the old scan and isolate its results. No catalogue imports, database writes, migrations or web changes are part of this release.

The original manga-eye mark appears in the floating Worlds launcher, switcher, Discover, authentication, first tour step, loading/empty states and profile footer. The launcher keeps its custom native navigation and uses a dark surface so the gold mark remains clear.

Native Google sign-in and **Connect Google** share Firebase accounts with the website. See [Google setup and device acceptance](GOOGLE_SIGN_IN.md). Android's package/certificate registration is still required, and iOS needs its real OAuth client before distribution. A new signed APK is required for the native module; these screenshots are a layout review, not evidence of completed device OAuth.

## Validation

- TypeScript and lint: pass, without lint warnings.
- 39 behavioral tests: pass, including searches beyond 40 and 300 titles, mixed-field/accent queries, hidden/private/adult filtering, cancelled scans, Google credential exchange/linking/cancellation and stale-account/duplicate protection.
- Expo Doctor: 20/20; Expo dependency check: pass using local SDK metadata after a network timeout.
- Android and iOS Hermes exports and Android prebuild: pass. CI additionally compiles the Android native modules for arm64.
- Browser review of the actual React Native screens with fixture I/O: full-catalogue search, result counts, clear filters, complete-catalogue popularity, Google sign-in/link layout, cancellation, 320px/390px phone widths: pass, zero page errors.
- Existing Worlds navigation review: state/scroll retention, back, small-phone controls, Watch pause/resume under the switcher and Studio shortcut: pass, zero page errors.

The browser review uses synthetic catalogue/accounts and performs no production authentication or publishing. Signed APK compilation, Google's certificate registration and real phone authentication remain separate acceptance steps.

## Screens

These are the implemented native React Native screens rendered for layout inspection with synthetic catalogue data. The installed Android app uses native views and Google's native account picker.

![Full-catalogue search finds a title after the first forty](screens/catalogue-search.png)

![Google sign-in and the original manga-eye mark](screens/google-auth.png)
