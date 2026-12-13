# Dailies for Hermes Desktop

Catch up on what your agents made without asking them to stop and explain it. Review an image, pause a clip or listen to a sound. Click **Add to chat** to put that exact revision in the normal Hermes draft. You decide what to say and when to send it.

**Early developer preview · Linux · not listed in the Hermes catalog.** Works with the Desktop plugin SDK and a matching agent plugin on the same backend. This is a separate community project, not a Hermes release.

## Try it

Use a disposable local Hermes profile for the preview. From an environment already pointing at that profile:

```sh
hermes plugins install https://github.com/Zeus-Deus/hermes-dailies --enable
```

In Desktop, enable **Desktop** on the Dailies plugin card for the same agent. If you installed while a backend was running, reopen the test app before starting a new chat. In the chat composer, use **+ → Dailies**. You can also use **Open Dailies** in the command palette. Closing the pane leaves the conversation and collection intact.

**Existing conversations:** Dailies doesn't scan old transcripts or follow their links. If a chat predates the plugin, ask Hermes to re-share the specific existing files you approve, for example: “Share the finished renders in this folder in Dailies. Don’t rerender or modify the originals.” This requires access to the files and a tool-enabled turn. The archive begins with those copies, not the original creation dates or worker assignments.

**Remove:** In the same profile run `hermes plugins uninstall hermes-dailies`, then restart the backend to unload existing hooks. This does not erase the separate preview archive. See Privacy and limits.

Try asking:

> Make a night scene. Share an early lighting pass and the finished one in Dailies under the same title. If you delegate, ask each artist to publish a preview as soon as it’s ready. Skip debug captures.

- **Feed** stacks revisions. Choose a version to inspect it. New arrivals wait behind a button so they don't move the card you're reading.
- **Catch up** shows changes since **Mark reviewed**. It keeps the latest version per stack, groups a batch of exports behind one card, and alternates contributors so one busy worker doesn't take over. Revisions of work you saved get priority, followed by explicit milestones and captioned updates. No extra inference runs to rank them. The recap uses titles and counts, not generated claims. **Feed** keeps the full history. **Compare** slides between consecutive images. Opening a chat or saving a version doesn't mark it read. **Saved** keeps bookmarks on this device.
- **Reel** gives each result room. **Board** lets you select several references for one draft.
- Click an image to mark a spot, or pause audio or video at the moment you mean. **Add to chat** inserts a text reference, not a binary upload. The main agent can resolve it with `dailies_preview` using the code after `#`. When you send a reference, a short hint tells the main agent which original delegate made it, if known. For edit requests the hint recommends checking `delegate_task` list and steering the matching live worker instead of doing its work. A queued note is not a finished edit. If the delegate is gone, the parent should ask before assigning a replacement. A missing or ambiguous code fails closed. Dailies never sends, interrupts or starts a model turn.

## What gets in

Dailies observes successful local `image_generate`, `video_generate` and `text_to_speech` results in the profile’s standard image, video and audio caches. It ignores remote URLs, arbitrary paths, logs and chat text. An agent with the `dailies` toolset can also share an export from a renderer or game engine:

1. Call `dailies_preview` with `action: prepare` to obtain two private, session-specific destinations. Choose one:
   - **Automatic**: configure a local renderer to write final previews to `auto_folder`. Give them descriptive names like `Garden_v01.png` and `Garden_v02.png`. Finish each file elsewhere and rename it into place atomically. Successful tool completions and the end of a turn collect changes (up to 16 files per pass). No poller wakes the agent. No further publish call is needed.
   - **Curated**: use `folder` and continue below.
2. Render or copy a finished preview into that folder using the agent's usual authorized tools. Use a single filename, not a link or subdirectory.
3. Call `action: publish` with `filename`, a stable `title` and an optional `caption` describing the change. To inspect a referenced snapshot, the parent calls `action: resolve` with its `id`.

Successive versions from the same producer, title and media kind form a stack. Repeated identical bytes are suppressed on immediate retries and first-time handoffs in the same conversation. An intentional rollback in an existing stack remains a revision. Catch up compares small RGB thumbnails of recent automatic stills by the same creator. This conservative heuristic can miss repeats or hide a small change. It never removes the originals from Feed. It needs Pillow; without it, exact matching and grouping still work. Automatic generations have no reliable shared title. For custom work, usefulness depends on what the agent chooses to publish.

## Privacy and limits

- No API key, analytics, external service, folder watcher or additional inference. Uses Hermes's authenticated plugin API. The pane reads metadata in pages of 24 and checks for changes every five seconds while active. Media loads in bounded chunks near the viewport. Saved is limited to 200 local bookmarks per chat. Collection runs in agent hooks even when the pane is closed.
- Like other plugins, this runs with your environment's permissions. The plugin receives tool and lifecycle events. It retains hashed session relationships, agent labels, model names, preview metadata and media bytes, not prompts, tool logs or transcripts. The active Hermes profile is the trust boundary; not designed for mutually untrusted users sharing one profile. Only publish content appropriate for that profile. Media is copied as-is, including embedded metadata.
- `$HERMES_HOME/dailies/` contains the SQLite archive, export folders and resolved copies. Snapshots survive source overwrites and app restarts. The archive stops accepting new media at 512 MiB of payloads. Staging and resolved files are separate and need manual housekeeping. To remove the data, stop the test backend first and remove only that profile's Dailies directory. This invalidates existing references. Desktop bookmarks and review state live separately in plugin storage.
- JPEG, PNG, WebP, MP3, WAV, Ogg audio, MP4 and WebM, up to 16 MiB per preview. Signature checks are not a full decoder. Playback and effective transfer size depend on the Desktop build and codec. Prefer short review copies. Use a local POSIX backend with the same profile and accessible filesystem. No support claim for remote routing, Windows, cross-profile delegation, session rotation during compression or sandbox exports with separate paths.
- No direct child steering, automatic highlight movie or T3 integration in this preview. A parent can still direct a child using its normal tools after you send a message.

## Development

```sh
python -m unittest discover -s tests -v
node --test tests/desktop.mjs
node --input-type=module --check < desktop/plugin.js
hermes plugins validate .
hermes plugins doctor . --ci
```

Install Pillow for the image tests. Use a private test home, not a running personal account. For an integration check publish two revisions from one worker and a clip from another. Keep a draft open, pin the older image and click Add to chat. Confirm the draft kept its text and the transcript didn't grow. Resolve the reference from the parent and compare its bytes to the first export. Try an unrelated chat: it must neither show nor resolve the preview. Reopen the first chat and check its saved versions and unread boundary.