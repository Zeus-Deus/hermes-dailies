import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const file = readFileSync(new URL("../desktop/plugin.js", import.meta.url), "utf8");
const load = (code) => import("data:text/javascript," + encodeURIComponent(code));
const slice = (from, to) => {
  const start = file.indexOf(from);
  assert.ok(start > 0, "missing " + from);
  return file.slice(start, file.indexOf(to, start));
};
const world = (routed) => `
  const sent = [];
  export const log = sent;
  const live = { get: () => "coder" };
  const state = { ${routed ? "gatewayProfile: live," : ""} gateway: { get: () => "open" },
    connectionId: { get: () => "local" }, focusedStoredSessionId: { get: () => "chat" },
    focusedSessionId: { get: () => "run" },
    focusedSessionOwner: { get: () => ({ connectionId: "studio-pc", profile: "default" }) } };
  const gatewayProfile = live;
  const host = { request: async (...a) => sent.push(["live", ...a]),
    requestProfile: async (...a) => sent.push(["owner", ...a]) };
  ${slice("function current(", "function reference(")}
  export { current, call };`;
const scope = { sid: "chat", runtime: "run", connection: "studio-pc", profile: "default" };

test("a chat on another machine works without switching gateways", async () => {
  const { current, call, log } = await load(world(true));
  assert.ok(current(scope));
  assert.ok(!current({ ...scope, connection: "local" }), "another machine's chat is not this one");
  await call(scope, "session.steer", { text: "x" });
  assert.equal(log[0][0], "owner", "never steer through the connected gateway");
  assert.deepEqual(log[0][1], { connectionId: "studio-pc", mode: "remote", profile: "default", targetProfile: "default" });
  await call({ ...scope, connection: "local", profile: "coder" }, "session.history", {});
  assert.equal(log[1][0], "live");
});
test("older Hermes, which cannot route plugin reads, still refuses the wrong gateway", async () => {
  const { current } = await load(world(false));
  assert.ok(!current(scope));
});
test("fullscreen steps through every card, including a batch", async () => {
  const { around } = await load(slice("function around(", "function Viewer(") + "\nexport { around };");
  const items = [{ id: "a", series: "1", related: [{ id: "b", series: "2" }] }, { id: "c", series: "3" }];
  const mid = around(items, { id: "b", series: "2" });
  assert.deepEqual([mid.before.id, mid.after.id, mid.index, mid.all.length], ["a", "c", 1, 3]);
  assert.equal(around(items, { id: "older", series: "3" }).before.id, "b", "an older version keeps its place");
  assert.equal(around(items, items[0]).before, undefined);
  assert.equal(around([], { id: "x", series: "9" }).after, undefined);
});
test("clicking opens the preview; marking a spot is a separate choice", () => {
  assert.match(file, /"Mark a spot"/);
  assert.match(file, /View full screen/);
});
