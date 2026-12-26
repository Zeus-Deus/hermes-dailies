import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const file = readFileSync(new URL("../desktop/plugin.js", import.meta.url), "utf8");

test("opening a local feed discovers work without contacting the agent", async () => {
  assert.doesNotMatch(file, /Ask Hermes to share a preview/);
  const start = file.indexOf("async function readHead(");
  assert.ok(start > 0);
  const code = file.slice(start, file.indexOf("function Feed("));
  const { readHead } = await import("data:text/javascript," + encodeURIComponent(`
    const current = scope => scope.active;
    const request = async (_,scope,path) => ({head:1,path});
    ${code}
    export { readHead };
  `));
  const calls = [];
  const scope = {sid:"root",connection:"local",active:true};
  const ctx = {rest:async (path,options) => {calls.push([path,options]);return {head:3,more:true}}};
  assert.equal((await readHead(ctx,scope)).head,3);
  assert.deepEqual(calls,[["/sync",{method:"POST",body:{session:"root"}}]]);
  assert.equal((await readHead(ctx,{...scope,connection:"remote"})).head,3);
  await assert.rejects(readHead(ctx,{...scope,active:false}));
  assert.equal(calls.length,2,"a chat on another machine collects its own work too");
  const failed = await readHead({rest:async()=>{throw Error()}},scope);
  assert.ok(failed.unavailable);
  assert.equal(failed.head,1);
  await assert.rejects(readHead({rest:async()=>{scope.active=false;return {head:12}}},scope));
});

test("an open feed follows new work unless the reader is mid-review", async () => {
  const start = file.indexOf("function freshest(");
  assert.ok(start > 0, "missing freshest");
  const code = file.slice(start, file.indexOf("function Feed("));
  const { freshest: follow } = await import(
    "data:text/javascript," + encodeURIComponent(code + "\nexport { freshest };")
  );
  assert.equal(follow(null, 437, false), 437, "first open shows the newest work");
  assert.equal(follow(437, 553, false), 553, "a long-open pane must not stay on yesterday");
  assert.equal(follow(437, 553, true), 437, "never move the page someone is reading");
  assert.equal(follow(553, 12, true), 12, "a smaller store never shows missing items");
  assert.equal(follow(437, undefined, false), 437);
});
test("following new work keeps the same view mounted, never a different filter", async () => {
  const start = file.indexOf("function sameView(");
  assert.ok(start > 0, "missing sameView");
  const code = file.slice(start, file.indexOf("function Feed("));
  const { sameView } = await import(
    "data:text/javascript," + encodeURIComponent(code + "\nexport { sameView };")
  );
  assert.ok(sameView({ through: 437, offset: 0 }, { through: 553, offset: 0 }));
  assert.ok(!sameView({ through: 437, offset: 24 }, { through: 553, offset: 0 }));
  assert.ok(!sameView({ through: 437, offset: 0 }, { through: 437, offset: 0, saved: "a" }));
  assert.ok(!sameView(undefined, { offset: 0 }));
});
test("helpers are not shadowed inside the feed component", () => {
  const body = file.slice(file.indexOf("function Feed("), file.indexOf("function Pane("));
  for (const name of ["freshest", "sameView", "viewed", "kept", "around", "call", "current", "decode", "useBytes", "reachable"])
    assert.doesNotMatch(body, new RegExp(`[\\[,]\\s*${name}\\s*[,\\]]|\\b(?:const|let|var)\\s+${name}\\b`), name);
});
