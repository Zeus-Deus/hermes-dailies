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
    const host = {revealPane: id => id};
    ${pane}`)
  );
  mod.default.register({ register: (c) => contributions.push(c) });
  const row = contributions.find((c) => c.area === "composer.attachments");
  assert.ok(row, "missing + menu contribution");
  assert.match(row.data.label, /Dailies/);
  assert.equal(row.data.run({}), "hermes-dailies:feed");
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
