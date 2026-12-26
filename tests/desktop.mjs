// Exercise the shipped functions directly; no browser, network or credentials.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const file = readFileSync(new URL("../desktop/plugin.js", import.meta.url), "utf8");
const start = file.indexOf("function reference(");
const end = file.indexOf("function Frame(");
const code = file.slice(start, end);
const { reference } = await import(
  "data:text/javascript," + encodeURIComponent(code + "\nexport { reference };")
);
test("safe, short, versioned reference with a location", () => {
  const item = { id: "a".repeat(24), mime: "image/png", version: 7, title: "hidden prompt" };
  const text = reference(item, " at 33%, 50%");
  assert.match(text, /v7 at 33%, 50%/);
  assert.ok(text.includes("#" + item.id.slice(0, 10)));
  assert.ok(!text.includes("hidden prompt") && !text.includes("resolve id"));
});
test("open from the native attachment menu without sending or touching the draft", async () => {
  const contributions = [];
  const pane = file.slice(file.lastIndexOf("export default"));
  const mod = await import(
    "data:text/javascript," +
      encodeURIComponent(`
    const ID = 'hermes-dailies';
    const COMPOSER_AREAS = {attachments:'composer.attachments'};
    const PALETTE_AREA = 'palette';
    export const opened = [];
    const host = {
      openWorkspace(id, opts) { opened.push({id,opts});return () => opts.onClose(); },
      revealPane: id => id
    };
    ${pane}`)
  );
  let cleanup;
  mod.default.register({
    register: (c) => contributions.push(c),
    onDispose: (fn) => {
      cleanup = fn;
    },
  });
  const row = contributions.find((c) => c.area === "composer.attachments");
  assert.ok(row, "missing + menu contribution");
  assert.match(row.data.label, /Dailies/);
  assert.equal(row.data.icon, "file-media");
  assert.ok(
    !contributions.some((c) => c.area === "panes"),
    "a static single-pane X disables the entire plugin",
  );
  row.data.run({});
  assert.equal(mod.opened.length, 1);
  assert.equal(mod.opened[0].opts.surface, "tool-panel");
  mod.opened[0].opts.onClose();
  row.data.run({});
  assert.equal(mod.opened.length, 2);
  cleanup();
});
test("a late read for a retired runtime cannot poison the replacement query", async () => {
  const start = file.indexOf("function current(");
  const end = file.indexOf("function reference(");
  const body = file.slice(start, end);
  const mod = await import(
    "data:text/javascript," +
      encodeURIComponent(`
    const ID = 'dailies'; let runtime='old';
    const gatewayProfile={get:()=> 'work'}, state={gateway:{get:()=> 'open'},
      focusedSessionOwner:{get:()=>({connectionId:'local',profile:'work'})},
      focusedStoredSessionId:{get:()=> 'stored'},focusedSessionId:{get:()=>runtime},
      connectionId:{get:()=> 'local'}};
    export function switchTo(next){runtime=next}
    ${body}
    export {request};
    export const partition=typeof readKey==='function'?readKey:s=>s.key;
  `)
  );
  const old = {
    sid: "stored",
    key: "work:stored",
    connection: "local",
    profile: "work",
    runtime: "old",
  };
  const next = { ...old, runtime: "new" };
  let finish;
  const pending = mod.request(
    {
      rest: () =>
        new Promise((r) => {
          finish = r;
        }),
    },
    old,
    "review",
  );
  mod.switchTo("new");
  finish("stale");
  await assert.rejects(pending, /Chat changed/);
  assert.notDeepEqual(mod.partition(old), mod.partition(next));
  assert.equal(await mod.request({ rest: async () => "fresh" }, next, "review"), "fresh");
  for (const key of file.matchAll(/queryKey: \[ID, ([^,]+),/g))
    assert.equal(key[1], "readKey(scope)");
});
test("review views and native insertion, never auto-send", () => {
  for (const name of [
    "Catch up",
    "Compare",
    "Add to chat",
    "Mark reviewed",
    "host.composer.insertText(",
  ])
    assert.ok(file.includes(name), name);
  assert.doesNotMatch(file, /host\.composer\.(submit|setDraft)/);
});
test("scrolling back reuses viewed previews within a bounded, runtime-isolated cache", async () => {
  const start = file.indexOf("async function loadMedia(");
  const code = file.slice(start, file.indexOf("function Frame("));
  const mod = await import(
    "data:text/javascript," +
      encodeURIComponent(`
    const ID = 'dailies';
    const readKey = s => [s.key, s.runtime];
    export const reads = [];
    async function request(_, scope, path, extra) {
      reads.push(extra.key);
      const raw = extra.key.startsWith('big') ? 'A'.repeat(300000) : 'AAAA';
      return { mime: 'image/jpeg', size: atob(raw).length, base64: raw };
    }
    ${code}
    export { viewed, SHELF };`),
  );
  const scope = { key: "chat", runtime: "one" };
  const item = { id: "a".repeat(24), mime: "image/jpeg" };
  const signal = new AbortController().signal;
  const first = await mod.viewed(null, scope, item, signal);
  assert.equal(await mod.viewed(null, scope, item, signal), first);
  assert.equal(mod.reads.length, 1, "scrolling back must not re-read the same bytes");
  await mod.viewed(null, { ...scope, runtime: "two" }, item, signal);
  assert.equal(mod.reads.length, 2, "a replaced runtime must not reuse another read");
  assert.ok(first instanceof Blob && first.type === "image/jpeg", "no giant data URLs");
  const many = Math.ceil(mod.SHELF / 225000) + 4;
  for (let i = 0; i < many; i++)
    await mod.viewed(null, scope, { id: "big" + i, mime: "image/jpeg" }, signal);
  await mod.viewed(null, scope, { id: "big0", mime: "image/jpeg" }, signal);
  assert.equal(mod.reads.filter((k) => k === "big0").length, 2, "the cache must stay bounded");
});
