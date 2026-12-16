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
  assert.equal((await readHead(ctx,{...scope,connection:"remote"})).path,"head");
  await assert.rejects(readHead(ctx,{...scope,active:false}));
  assert.equal(calls.length,1);
  const failed = await readHead({rest:async()=>{throw Error()}},scope);
  assert.ok(failed.unavailable);
  assert.equal(failed.head,1);
  await assert.rejects(readHead({rest:async()=>{scope.active=false;return {head:12}}},scope));
});
