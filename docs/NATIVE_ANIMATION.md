# Native animation and motion · 0.6.0

The screening room is reachable from Discover and the Worlds switcher. It shows approved creator animations, open-license releases and official external streams from the existing website catalogue. Search covers titles, creators and synopses; source filters distinguish original uploads from official watch links. The episode screen plays hosted videos in a native player, with native seeking, volume and fullscreen controls. Official streams open their provider in the system browser.

Creator Studio and the profile link to Animation Studio. Creators can submit a series with the same rights/permission fields as the website, see review notes, upload and preview episodes while their series is pending, and inspect each episode’s status. Imported videos must be exported MP4, MOV or WebM files of up to 500 MB and two hours. The readable file’s size is checked again before uploading. Upload progress and cancellation are native. A failed server submission retains its uploaded media for retry; a lost-response retry can recognise the same already-accepted episode. A different video at the same episode number remains a conflict.

The staff control room has an Animation section for pending series and episodes, private episode previews, permission evidence, approval/rejection with feedback, published-series takedowns and rights-report resolution. The existing authenticated server decides every permission and records its existing moderation audit. Episodes cannot be published before their parent series is approved. Creator, staff and guest previews do not create revenue receipts. Signed-in public viewers use the website’s server-verified watch endpoint only after twenty seconds of active playback; seeks and paused/background time are excluded.

## Shared service

| Flow | Existing website endpoint |
| --- | --- |
| Approved catalogue / public series | `GET /api/animation`, `GET /api/animation?id=…` |
| Creator’s projects | `GET /api/animation?mine=1` |
| Series submission | `POST /api/animation` |
| Public / authorised private episodes | `GET /api/animation/episodes?seriesId=…[&mine=1]` |
| Episode verification and submission | `POST /api/animation/episodes` |
| Staff queues and decisions | `GET`, `POST /api/animation/review` |
| Rights reports and staff resolution | `GET`, `POST`, `PATCH /api/animation/report` |
| Playback receipt | `POST /api/animation/watch` |

Videos upload to the existing Cloudinary account under `animations/{uid}/{seriesId}`. The website re-verifies the asset using its private Cloudinary credentials before accepting an episode. No API secrets belong in the app. If that existing server verification is not configured, the app shows the server’s error and keeps the uploaded result ready for retry. There are no new collections, indexes, rules or server environment requirements beyond the website’s existing animation service.

## Motion and lifecycle

Worlds and Discover have slow, counter-rotating background orbits rendered on the UI thread. They stop when hidden, unfocused or backgrounded, and remain still under system or app reduced-motion preferences. Tab transitions fade; creator actions use native stack transitions; buttons and section reveals retain the shared motion preferences. Animation playback pauses on blur, background and when opening a report sheet; returning never unexpectedly restarts it.

## Validation

TypeScript, ESLint and 75 behavioral tests pass. Tests cover approval filtering, private-account isolation, input validation, server moderation routes, upload boundaries/cancellation, submission retries, playback receipts, player focus/background behavior and orbit cleanup. Both Android and iOS Hermes exports, the 20 Expo Doctor checks and generated Android microphone-permission validation pass.

Full Android arm64 debug compilation also passes locally (`:app:assembleDebug`, 577 tasks), including the native audio, private-media and Reanimated modules. Hosted GitHub Actions jobs still fail before runner allocation, independently of that local build.

These checks do not substitute for a signed APK install or authenticated two-device QA. Real upload delivery, fullscreen/keyboard feel, voice recording, private media, moderation and cross-client syncing still need device testing. Full website parity remains a separate goal; calls, closed-app push, stories, Spotify and offline reading are outside this change.
