# Mobile 0.12.1 — voice previews and book-download file races

The phone reports exposed an Expo SDK 58 migration error: `File.copy()` and `Directory.move()` return promises, but recording retention, outbox staging, creator image retention and chapter commits treated them as synchronous. Recording sources could be deleted before copying finished; chapter cleanup could race a folder move and target the relocated chapter.

## Changes

- Await native file copies and verify the destination exists with the complete byte count before handing it to preview, upload or creator drafts. A recording source remains available until its retained copy is complete. Outbox retries never copy a file onto itself.
- Await chapter-folder moves before marking downloads complete. Cleanup uses the immutable original temporary path, never the moved directory object. Cleanup failures cannot replace the original download error or delete a completed chapter.
- Distinguish missing/empty voice recordings from files that really exceed 25 MB. Keep actual preparation errors in the outbox.
- Replace the static loading hourglass with a spinner and an eight-second failure/retry state. A source that becomes playable after retry can play normally; seek and speed controls wait for loading.
- Apply the same asynchronous-copy correction to full-page creator image drafts. No dependency, signing, Firebase project or server configuration change is required.

## Verification

The delayed-recording-copy and delayed-chapter-move regression tests both fail against the pre-fix source. Tests cover copy truncation, source lifetime, missing/empty/oversized uploads, stalled player retry, cancelled recordings, incomplete download cleanup, failed moves, repair retries and offline reopening. Final TypeScript, lint, suite and Android/iOS export results are recorded in the release PR.

Physical Android acceptance remains required: record a new voice note, preview it, send it, play it from the delivered bubble; download the previously failing book and reopen it with data off. A recording whose only bytes were already deleted by an older build cannot be recovered and must be recorded again. Existing complete book downloads and account ownership are preserved.

This patch includes the 0.12.0 chat, creator, discovery and background-push work; its phone checks remain in `MOBILE_0120_QA.md`.
