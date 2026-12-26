# Dailies for Hermes Desktop

See what your agents made while you were away. Browse images, video and sound beside the chat, compare versions, and send feedback about the exact spot or moment you mean.

<img src="docs/screenshots/dailies.png" width="1200" alt="Dailies in Hermes Desktop: six night scenes beside the design conversation, with a saved view and the option to draft a new pass.">

*Real Desktop plugin with selected Midnight Pier artwork. The conversation, model labels and artist assignments are demonstration data.*

## Install

Community preview for recent Hermes Desktop on Linux. Uses the public plugin SDK, not a fork. Not yet reviewed or listed in the Hermes catalog. Review the source and try a separate local profile first: plugins run with your profile’s permissions.

```sh
hermes plugins install https://github.com/Zeus-Deus/hermes-dailies --enable
```

In **Hermes Market → Dailies**, turn on **Desktop** for the same agent. Restart the backend if it was already running, then open a chat and choose **+ → Dailies** or **Open Dailies** from the command palette. Hover the tab and click × to close it. The sidebar can also be hidden.

## Uninstall

```sh
hermes plugins uninstall hermes-dailies
```

Use the same profile. Turn off the Desktop switch if still enabled and restart the backend to unload existing hooks. Uninstalling does not delete your archive or local bookmarks.

## Review a project

- **Feed** stacks versions. **Board** shows the collection and lets you pick multiple references. **Reel** gives each result room. New work appears at the top while you’re there. Scrolled down or paging, it waits behind **Jump to latest** so you don’t lose your place. Scrolling back reuses previews you already viewed. Work is ordered by when it was made, so recovered older files never cover newer ones.
- **Click a preview** to see it full screen. Use ← and → to step through, click the image for its actual size and press Esc to close. Clips over 16 MB show a still and load when you press play. Stills need `ffmpeg` on the chat's machine.
- **Catch up** shows changes since **Mark reviewed**. It groups batches and near-duplicates and alternates contributors. Revisions of saved work get priority. Ranking is local and uses no model tokens.
- **Save** bookmarks a specific version. **Just save** does nothing else. When a turn is running, **Request one pass** sends a separate, explicit steering note asking for one alternative, a caption and a comparison. When idle, **Draft one pass** adds an editable request to chat instead. No background job starts. A queued note is not a guarantee of delivery or completion. The agent may spend tokens or use tools; the one-pass limit is a request, not a billing cap.
- **Compare** slides between consecutive images. Choose **Mark a spot** and click the image, or pause a video or sound. **Add to chat** inserts a version reference into your existing draft, not a binary upload. You choose when to send. The main agent can look up the media and check whether its original creator is available for feedback.

## Chats on other machines

The pane follows the chat you are looking at, whichever gateway is connected. Previews stay on the machine that made them and are read through your existing Hermes connection. Install and enable Dailies for that agent on that machine too, at the same version. Needs a Hermes Desktop that routes plugin requests to the chat's owner (it exposes `host.state.gatewayProfile`); older builds ask you to connect to the chat's own profile first.

## Bring in earlier work

Choose **Import → Choose files**. Optionally click **Match this chat** to check only selected files whose names appeared in assistant media references. Review the list and confirm **Import**. This copies existing files without regenerating them. It does not scan directories, open transcript paths, fetch URLs or infer who created an old file. A name match is not proof of identity. Previously compressed or missing references may not be visible. You can still select files yourself.

Import accepts up to 40 files at once, 200 MB each. Copies include embedded metadata; check the files before importing. If an import is interrupted, incomplete bytes are bounded and pruned on later imports after ten minutes. Repeated identical imports do not create new versions.

## Automatic review while you work

Open **+ → Dailies** in the chat. You don't need to send a message. The pane checks for completed work, including earlier results from the current conversation and its registered helpers. A long first review fills in batches. Newest work is always first. **Jump to latest ↑** brings it into view without moving a shot you're reviewing.

- Every image, clip or sound the main agent sends you with a `MEDIA:` line is kept, from any folder, including earlier ones in the same chat. The file must be a regular file you own, reached without links, with a matching signature, at most 200 MB and unchanged since it was posted. Paths in prose, code, quotes, tool output, subagent replies or your own messages are ignored. Posts are also saved while the pane is closed, before a later export can overwrite them.
- For other work, the chat's backend uses read-only, session-bound tool records in the profile’s `state.db`, not paths in chat prose or terminal logs. It pairs successful results with their exact tool call. Both Hermes and Dailies must agree on delegated ownership. No project scans, model turns or external requests.
- Besides the normal generation caches, a successful full-image `vision_analyze` check can surface a still in `$HERMES_HOME/cache/<task>/{previews,renders,exports,frames}/` or a numbered `view_00000`, `frame_00000` or `render_00000` file under `<task>/<pass>/`. Only regular, owned PNG, JPEG or WebP files from the session's time window qualify. Links, crops, URLs, replaced files, reserved input/reference names and arbitrary folders are skipped. Keep private material out of these output folders: location and name checks cannot tell what an image depicts.
- Engine checks become metadata-stripped JPEG review copies (up to 1280 pixels on the long side, using Pillow). Their label comes from the output name and the creator is the agent that checked it, not necessarily its author. Rechecks and close visual repeats are suppressed. Explicit `_v01`, `_v02` suffixes in one folder stack as revisions. Catch up groups checks from the same agent in 15-minute windows; **Next** steps through a batch. Feed and Board keep individual shots.
- Discovery advances while the pane is open, then resumes from its saved position. It cannot reconstruct bytes overwritten or deleted before discovery. Missing tool records, unsupported storage layouts, or work outside the eligible locations may require **Import**. Use explicit exports for arbitrary project media or full-resolution originals.

## What gets in

Dailies observes successful local `image_generate`, `video_generate` and `text_to_speech` results in the profile’s standard image, video and audio caches. Automatic capture ignores remote URLs, arbitrary paths, logs and chat text other than `MEDIA:` deliveries. An agent with the `dailies` toolset can also share an export from a renderer or game engine:

1. Call `dailies_preview` with `action: prepare` to obtain two private, session-specific destinations. Choose one:
   - **Automatic**: configure a local renderer to write final previews to `auto_folder`. Give them descriptive names like `Garden_v01.png` and `Garden_v02.png`. Finish each file elsewhere and rename it into place atomically. Successful tool completions and the end of a turn collect changes (up to 16 files per pass). No poller wakes the agent. No further publish call is needed.
   - **Curated**: use `folder` and continue below.
2. Render or copy a finished preview into that folder using the agent's usual authorized tools. Use a single filename, not a link or subdirectory.
3. Call `action: publish` with `filename`, a stable `title` and an optional `caption` describing the change. To inspect a referenced snapshot, the parent calls `action: resolve` with its `id`. To return a follow-up, publish with `revises` set to the ten-character reference code, a caption explaining the change and a new filename. The plugin checks the owner, media kind and latest version before linking the result.

Successive versions from the same producer, title and media kind form a stack. Repeated identical bytes are suppressed on immediate retries and first-time handoffs in the same conversation. An intentional rollback in an existing stack remains a revision. Catch up compares small RGB thumbnails of recent automatic stills by the same creator. This conservative heuristic can miss repeats or hide a small change. It never removes the originals from Feed. It needs Pillow; without it, exact matching and grouping still work. Automatic generations have no reliable shared title. For custom work, usefulness depends on what the agent chooses to publish.

## Privacy and limits

- No separate key, analytics, external service or folder watcher. Browsing and importing do not invoke a model. Uses Hermes's authenticated plugin API. The pane reads metadata in pages of 24 and checks for changes every five seconds while active. Media loads in bounded chunks near the viewport. Saved is limited to 200 local bookmarks per chat. The original generation and export hooks also run when the pane is closed.
- Like other plugins, this runs with your environment's permissions. The plugin receives tool and lifecycle events. It retains hashed session relationships, agent labels, model names, preview metadata and media bytes, not prompts, tool logs or transcripts. The active Hermes profile is the trust boundary; not designed for mutually untrusted users sharing one profile. Only publish content appropriate for that profile. Media is copied as-is, including embedded metadata.
- `$HERMES_HOME/dailies/` contains the SQLite archive, export folders and resolved copies. Media sits in `media/` beside the database, stored once per distinct file and sharing disk blocks with the original where the filesystem supports it. Snapshots survive source overwrites and app restarts. The archive stops accepting new media at 10 GB, or when the disk has less than 2 GB free, and the pane says so. Nothing is deleted automatically. Exported and resolved files are separate and need manual housekeeping. To remove the data, stop the test backend first and remove only that profile's Dailies directory. This invalidates existing references. Desktop bookmarks and review state live separately in plugin storage.
- JPEG, PNG, WebP, MP3, WAV, Ogg audio, MP4 and WebM, up to 200 MB per preview. Signature checks are not a full decoder. Playback and effective transfer size depend on the Desktop build and codec. Prefer short review copies. Use a local POSIX backend with the same profile and accessible filesystem. No support claim for Windows, cross-profile delegation, session rotation during compression or sandbox exports with separate paths.
- No direct child steering, automatic highlight movie or T3 integration in this preview. A parent can still direct a child using its normal tools after you send a message.

## Development

```sh
python -m unittest discover -s tests -v
node --test tests/*.mjs
node --input-type=module --check < desktop/plugin.js
hermes plugins validate .
hermes plugins doctor . --ci
```

Install Pillow for the image tests. Use a private test home, not a running personal account. For an integration check publish two revisions from one worker and a clip from another. Keep a draft open, pin the older image and click Add to chat. Confirm the draft kept its text and the transcript didn't grow. Resolve the reference from the parent and compare its bytes to the first export. Try an unrelated chat: it must neither show nor resolve the preview. Reopen the first chat and check its saved versions and unread boundary.