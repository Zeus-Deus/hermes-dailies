# Dailies

A standalone Hermes plugin. Let people review creative work without reading a transcript or waking an agent.

- `__init__.py` registers hooks and the preview tool. `feed.py` owns byte admission, session lineage, snapshots and deduplication. Use the same admission checks for any new producer. Never glob projects or scrape transcripts for paths: neither authorizes a file read.
- `dashboard/plugin_api.py` is a read-only Hermes API, not an independent server. Require the exact owner and preview. Never accept a path over HTTP.
- `desktop/plugin.js` is the shipped ESM entry, not JSX. Use React and `@hermes/plugin-sdk` only. Follow the active theme. Insert references into the exact owning composer only after a click. Never submit or replace a draft. Never turn a bookmark into an agent instruction.
- Keep runtime state under the active profile, not in Git. No credentials, real conversations, private project assets, local paths, account screenshots or identifying logs in commits. Use synthetic fixtures. Match the manifest to actual registrations.
- Add a failing regression before changing behavior. Run `python -m unittest discover -s tests -v`, `node --input-type=module --check < desktop/plugin.js`, `hermes plugins validate .` and `hermes plugins doctor . --ci`. Use a disposable home and isolated Desktop for live checks; follow the README. Check both the saved draft and the unchanged transcript. A direct tool call is not a model turn.
- Commit only reviewed files with a public-safe identity and no automated attribution. Scan the staged changes and outgoing history before pushing. No release, installer change, or catalog submission without owner approval. For catalog review pin a tested immutable commit, not a moving branch.
