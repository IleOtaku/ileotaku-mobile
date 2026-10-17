# Native Clip Studio · v0.3

Tap **+** in the feed or **Clip Studio & drafts** in Profile. Signed-in readers and creators can publish feed clips under the same policy as the website; story publishing and staff controls remain in the web Creator Studio.

## Editing and drafts

- Import a finished MP4, MOV, M4V or WebM up to 100 MB through the system gallery or Files picker. CapCut, Alight Motion, After Effects and Premiere exports work as videos; their editable project formats are not imported.
- Preview locally, trim start/end, choose a cover frame, crop from the centre to original/9:16/1:1/16:9, and keep or remove original audio. Add a caption, hashtags and optional editing-app credit.
- Up to ten drafts per account/device save automatically, including a durable source copy outside the picker cache. Backgrounding, leaving and Save draft & close flush the latest edit. Replacing a clip removes its previous device copy after saving the replacement.
- **Finish clip** explicitly uploads the source to the existing media service and downloads the edited MP4 with cancellable native progress. A completed upload is checkpointed for retries. Editing the crop, trim, cover or audio invalidates a previous finished result.
- Share/save the finished MP4 through the system sheet, or publish it to the shared feed. Output is capped at 1080p bounds without upscaling a small source. Native multi-clip composition, overlays, speed changes and soundtrack mixing are outside this slice.

## Shared data and failure handling

The public client upload settings in `config/media.public.json` match the deployed website. Draft metadata and source copies live on the device; finishing sends the source to Cloudinary. Unsigned uploaded assets use normal public delivery URLs, as on the website. Saving or deleting a device draft does not create/delete a shared feed post, or remotely delete an already uploaded Cloudinary asset.

Publishing uses the same `creatorFeed` fields, algorithm and Firestore rules as the website. A transaction re-reads the current profile for account restrictions and badges. The draft ID is its post ID, so a retry after a lost response does not create another post. No membership, verification, staff privileges or paid boost can be granted by this flow. The device draft clears after a confirmed publish and the native feed refreshes.

Uploads and renders release native tasks; failed render downloads remove partial files. Leaving the studio cancels active media work. Successful edited exports stay in the OS-managed cache for system sharing. Drafts are scoped to the account and never displayed for another signed-in user.

## Validation

The deterministic tests cover exported-file/size validation, trim and cover boundaries, actual delivery transformations, durable copies, concurrent saves, account/file isolation, draft limits and background flushes, publish idempotency, fresh profile restrictions, native upload cancellation/progress, partial download cleanup and Android download summaries. See `scripts/studio.test.cjs`.

A read-only Cloudinary demo transformation returned a 1.001-second 270 × 480 MP4 with no audio stream for a requested one-second vertical muted cut. No production media was uploaded. The phone-size browser preview uses isolated I/O adapters to exercise draft restoration, media preparation, stale-render invalidation, sharing invocation and publish navigation. Native picker/transfer/codec behavior and real account publishing still need the signed-device acceptance pass in [INSTALL_ANDROID.md](INSTALL_ANDROID.md).
