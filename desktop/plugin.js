import { host, PALETTE_AREA, useQuery, useValue } from "@hermes/plugin-sdk";
import { createElement as h, useEffect, useRef, useState } from "react";

const ID = "hermes-dailies";
const state = host.state;
const gatewayProfile = state.gatewayProfile || state.profile;
const css = `
.dailies{color:var(--ui-text-primary,inherit);height:100%;display:flex;flex-direction:column;container-type:inline-size;font-size:13px;line-height:1.45;min-width:0;--muted:var(--ui-text-secondary,currentColor);--line:var(--ui-stroke-secondary,currentColor);--wash:color-mix(in srgb,currentColor 7%,transparent)}
.dailies *{box-sizing:border-box}.dailies .line{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.dailies .push{margin-inline-start:auto}.dailies .top{padding:10px 12px;border-bottom:1px solid var(--line);display:grid;gap:7px}
.dailies .rail{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 14px 14px;overflow-anchor:none}
.dailies .reel{scroll-snap-type:y proximity}.dailies .reel article{min-height:100%;display:flex;justify-content:center;flex-direction:column;scroll-snap-align:start}
.dailies .board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:0 14px;align-content:start}
.dailies article{min-width:0;padding:16px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.dailies .author{font-size:12px;color:var(--muted);gap:4px}.dailies .author strong{font-weight:600;max-width:100%}.dailies h3{margin:6px 0 0;font-size:15px;font-weight:600;letter-spacing:-.02em}.dailies p{margin:4px 0 9px}.dailies .sub{font-size:12px;color:var(--muted)}
.dailies button{display:inline-flex;align-items:center;justify-content:center;gap:5px;font:inherit;font-weight:500;cursor:pointer;padding:5px 9px;border-radius:8px;min-height:31px;color:inherit;background:transparent;border:0}.dailies button:hover,.dailies button[aria-pressed=true],.dailies .action{background:var(--wash)}.dailies button:hover{outline:1px solid var(--line)}.dailies button:disabled{opacity:.55;cursor:default}.dailies button:focus-visible{outline:2px solid currentColor}.dailies .bar{margin-top:9px;font-size:12px;gap:4px}.dailies .on{color:var(--ui-accent,currentColor)}
.dailies .frame{min-height:72px;margin-top:10px;display:grid;place-items:center;position:relative;background:var(--wash);border-radius:11px;overflow:hidden}.dailies .frame video,.dailies audio,.dailies img{width:100%;display:block;max-height:62vh;object-fit:contain;min-width:0}.dailies .picture{position:relative;width:fit-content;max-width:100%;cursor:crosshair;display:block;padding:0}.dailies .picture img{width:auto;max-width:100%;height:auto}.dailies .spot{position:absolute;background:var(--ui-accent);border:2px solid white;box-shadow:0 0 0 1px #0009;border-radius:50%;width:15px;height:15px;transform:translate(-50%,-50%);pointer-events:none}.dailies .empty{padding:24px 18px;line-height:1.6}.dailies .foot{border-top:1px solid var(--line);padding:10px 12px}.dailies .tag{font-size:11px;color:var(--ui-accent);font-weight:600}.dailies .more{padding:16px 0;grid-column:1/-1}.dailies .saved svg{fill:currentColor}
@container (max-width:320px){.dailies button{padding-inline:6px}.dailies .rail{padding-inline:10px}.dailies .bar{gap:2px}}`;

function button(label, onClick, attrs = {}) {
  return h("button", { type: "button", onClick, ...attrs }, label);
}
function bookmark() {
  return h(
    "svg",
    {
      width: 15,
      height: 15,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.7,
      "aria-hidden": true,
    },
    h("path", { d: "M6 3H18Q19 3 19 5V21L12 16L5 21V5Q5 3 6 3Z" }),
  );
}
function current(scope) {
  const owner = state.focusedSessionOwner.get();
  return (
    state.gateway.get() === "open" &&
    scope.sid === state.focusedStoredSessionId.get() &&
    scope.runtime === state.focusedSessionId.get() &&
    scope.connection === state.connectionId.get() &&
    scope.profile === gatewayProfile.get() &&
    owner?.profile === scope.profile &&
    owner.connectionId === scope.connection
  );
}
async function request(ctx, scope, path, extra = {}) {
  if (!current(scope)) throw Error("Chat changed");
  const result = await ctx.rest(
    "/" + path + "?" + new URLSearchParams({ session: scope.sid, ...extra }),
  );
  if (!current(scope)) throw Error("Chat changed");
  return result;
}
function reference(item, where) {
  // Deliberately omit arbitrary model text, URLs and filenames from the draft.
  return `Dailies ${item.mime.split("/")[0]} v${item.version}${where} — dailies_preview resolve id ${item.id}`;
}
function Frame({ ctx, scope, item, pin, setPin, player }) {
  const box = useRef(null);
  const [visible, show] = useState(false);
  const [bad, failed] = useState(false);
  const height = useRef(72);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && box.current)
          height.current = Math.max(72, box.current.offsetHeight);
        show(entry.isIntersecting);
        if (!entry.isIntersecting) player.current?.pause();
      },
      { rootMargin: "140px" },
    );
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [player]);
  const media = useQuery({
    queryKey: [ID, scope.key, "media", item.id],
    queryFn: () => request(ctx, scope, "media", { key: item.id }),
    enabled: visible,
    staleTime: Infinity,
    gcTime: 5000,
    retry: false,
  });
  const kind = item.mime.split("/")[0];
  const src =
    visible && media.data?.mime === item.mime
      ? `data:${item.mime};base64,${media.data.base64}`
      : null;
  let view = h("span", { className: "sub" }, "Loading preview…");
  if (bad || media.isError)
    view = button("Preview unavailable · Retry", () => {
      failed(false);
      media.refetch();
    });
  else if (src && kind === "image") {
    view = button(
      [
        h("img", {
          src,
          key: "photo",
          alt: item.title,
          draggable: false,
          onError: () => failed(true),
        }),
        pin &&
          h("span", {
            key: "pin",
            className: "spot",
            style: { left: pin.x + "%", top: pin.y + "%" },
          }),
      ],
      (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const at = (v, start, size) =>
          Math.max(0, Math.min(100, Math.round(((v - start) * 100) / size)));
        setPin(
          e.detail === 0
            ? { x: 50, y: 50 }
            : { x: at(e.clientX, rect.left, rect.width), y: at(e.clientY, rect.top, rect.height) },
        );
      },
      {
        className: "picture",
        title: "Click a spot to mark it",
        "aria-label": "Mark a spot on " + item.title,
      },
    );
  } else if (src && ["audio", "video"].includes(kind)) {
    view = h(kind, {
      src,
      controls: true,
      playsInline: true,
      preload: "metadata",
      ref: player,
      onError: () => failed(true),
    });
  }
  return h(
    "div",
    { ref: box, className: "frame", style: { minHeight: src ? 72 : height.current } },
    view,
  );
}
function Card({ ctx, scope, versions, saved, toggleSave, selected, pick, add, seen, mode }) {
  const [chosen, choose] = useState(null);
  const item = versions.find((x) => x.id === chosen) || versions[0];
  const [mark, setMark] = useState(null);
  const pin = mark?.id === item.id ? mark : null;
  const player = useRef(null);
  const ref = () =>
    reference(
      item,
      pin
        ? ` at ${pin.x}% from left, ${pin.y}% from top`
        : player.current
          ? ` at ${player.current.currentTime.toFixed(1)}s`
          : "",
    );
  const savedNow = saved.includes(item.id);
  const agent = item.agent.replace(/^sa-(\d+)-[a-f0-9]+$/, (_, n) => "Agent " + (Number(n) + 1));
  const saveLabel = savedNow ? "Remove from saved" : "Save this version";
  return h(
    "article",
    {},
    h(
      "div",
      { className: "line author" },
      h("strong", { title: item.agent }, agent),
      item.model && ` · ${item.model}`,
      h(
        "span",
        { className: "push" },
        new Date(item.created * 1000).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      ),
      button(bookmark(), () => toggleSave(item.id), {
        title: saveLabel,
        "aria-label": saveLabel,
        className: savedNow ? "saved on" : "",
      }),
    ),
    h(
      "h3",
      {},
      item.title.replace(/^(Image|Voice) · [0-9a-f]{8}$/, "$1 preview"),
      " ",
      h("span", { className: "sub" }, `v${item.version}`),
      item.seq > seen && h("span", { className: "tag" }, "  New"),
    ),
    item.caption && h("p", {}, item.caption),
    h(Frame, {
      key: item.id,
      ctx,
      scope,
      item,
      pin,
      setPin: (p) => setMark({ ...p, id: item.id }),
      player,
    }),
    pin &&
      h(
        "div",
        { className: "line sub" },
        `Marked ${pin.x}%, ${pin.y}%`,
        button("Clear", () => setMark(null)),
      ),
    h(
      "div",
      { className: "line bar" },
      button("Add to chat", () => add([ref()]), {
        className: "action",
        title: "Insert a reference into the current draft. Nothing is sent.",
      }),
      versions.length > 1 &&
        h(
          "select",
          {
            "aria-label": "Compare versions",
            value: item.id,
            onChange: (e) => choose(e.target.value),
          },
          versions.map((x, i) =>
            h("option", { key: x.id, value: x.id }, `v${x.version}${i === 0 ? " · Latest" : ""}`),
          ),
        ),
      mode === "Board" &&
        button(selected[item.id] ? "Selected" : "Select", () => pick(item.id, ref()), {
          "aria-pressed": !!selected[item.id],
          className: "push",
        }),
    ),
  );
}
function Feed({ ctx, scope }) {
  const key = scope.key;
  const [mode, setMode] = useState("Feed");
  const [saved, setSaved] = useState(() => ctx.storage.get(key + ":saved", []));
  const [seen, setSeen] = useState(() => ctx.storage.get(key + ":seen", 0));
  const [filter, setFilter] = useState("All");
  const [selected, select] = useState({});
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState(false);
  const [loading, busy] = useState(false);
  const [message, setMessage] = useState("");
  const rail = useRef(null);
  const pending = useRef(false);
  const latest = useQuery({
    queryKey: [ID, key, "feed"],
    queryFn: () => request(ctx, scope, "feed"),
    refetchInterval: 5000,
    retry: false,
  });
  const head = latest.data?.items;
  useEffect(() => {
    if (head)
      setRows((prev) => {
        if (prev.length) return prev;
        return head;
      });
  }, [head]);
  useEffect(() => {
    if (head?.length === 60 && !rows.length) setMore(true);
  }, [head, rows.length]);
  function fresh() {
    const overlap = head.some((x) => x.id === rows[0]?.id);
    const ids = new Set(head.map((x) => x.id));
    setRows(overlap ? [...head, ...rows.filter((x) => !ids.has(x.id))] : head);
    if (!overlap || rows.length < 60) setMore(head.length === 60);
    setFilter("All");
    rail.current.scrollTop = 0;
  }
  async function older() {
    busy(true);
    try {
      const page = await request(ctx, scope, "feed", { before: String(rows.at(-1).seq) });
      setRows((prev) => [...prev, ...page.items.filter((x) => !prev.some((y) => y.id === x.id))]);
      setMore(page.items.length === 60);
    } catch {
      setMessage("Could not load older previews. Try again.");
    } finally {
      busy(false);
    }
  }
  async function add(refs) {
    if (pending.current) return;
    if (!current(scope) || !scope.runtime) {
      setMessage("Open the original chat to add this preview.");
      return;
    }
    pending.current = true;
    try {
      const ok = await host.composer.insertText(scope.runtime, refs.join("\n") + "\n", {
        mode: "block",
      });
      if (!ok) throw Error("No matching input");
      select({});
      setMessage("Added to your draft. Nothing sent.");
      if (current(scope)) host.composer.focus(scope.runtime);
    } catch {
      setMessage("Could not reach this chat’s input. Reopen the chat and retry.");
    } finally {
      pending.current = false;
    }
  }
  function toggleSave(id) {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    ctx.storage.set(key + ":saved", next);
    setSaved(next);
  }
  function pick(id, text) {
    const next = { ...selected };
    if (next[id]) delete next[id];
    else next[id] = text;
    select(next);
  }
  const groups = new Map();
  for (const item of rows) {
    if (filter === "Saved" && !saved.includes(item.id)) continue;
    if (filter === "New" && item.seq <= seen) continue;
    if (!groups.has(item.series)) groups.set(item.series, []);
    groups.get(item.series).push(item);
  }
  const olderUnseen = more && rows.at(-1)?.seq > seen;
  const unread = new Set(rows.filter((x) => x.seq > seen).map((x) => x.series)).size;
  const refs = Object.values(selected);
  const hasNew = head?.length && rows.length && head[0].seq > rows[0].seq;
  return h(
    "div",
    { className: "dailies" },
    h("style", {}, css),
    h(
      "div",
      { className: "top" },
      h(
        "div",
        { className: "line" },
        ["Feed", "Reel", "Board"].map((v) =>
          button(
            v,
            () => {
              setMode(v);
              rail.current.scrollTop = 0;
            },
            { key: v, "aria-pressed": mode === v },
          ),
        ),
        h(
          "select",
          {
            "aria-label": "Show previews",
            className: "push",
            value: filter,
            onChange: (e) => {
              setFilter(e.target.value);
              rail.current.scrollTop = 0;
            },
          },
          ["All", "New", "Saved"].map((x) => h("option", { key: x, value: x }, x)),
        ),
      ),
      hasNew
        ? button("New previews ↑", fresh, { className: "action on", disabled: loading })
        : unread > 0 &&
            h(
              "div",
              { className: "line sub" },
              h("span", {}, `${unread}${olderUnseen ? "+" : ""} new since last review`),
              button(
                "Mark reviewed",
                () => {
                  const seq = rows[0].seq;
                  ctx.storage.set(key + ":seen", seq);
                  setSeen(seq);
                  setFilter("All");
                },
                {
                  className: "push",
                  disabled: olderUnseen,
                  title: olderUnseen ? "Load older previews first" : "Mark this batch reviewed",
                },
              ),
            ),
      latest.isError &&
        button("Feed unavailable · Retry", () => latest.refetch(), { className: "sub" }),
    ),
    h(
      "div",
      { className: "rail " + mode.toLowerCase(), ref: rail },
      !groups.size &&
        h(
          "div",
          { className: "empty" },
          more
            ? "No matches in this batch. Load older previews below."
            : latest.isError
              ? "Check that the agent plugin is enabled for this profile."
              : latest.isPending
                ? "Checking for previews…"
                : filter === "Saved"
                  ? "Bookmark a version to keep it here."
                  : filter === "New"
                    ? "You’re caught up."
                    : "Ask Hermes to share a preview in Dailies. Images, clips and sounds will appear here while work continues.",
        ),
      [...groups].map(([series, versions]) =>
        h(Card, {
          key: series,
          ctx,
          scope,
          versions,
          saved,
          toggleSave,
          selected,
          pick,
          add,
          seen,
          mode,
        }),
      ),
      more &&
        h(
          "div",
          { className: "more" },
          button(loading ? "Loading…" : "Load older previews", older, { disabled: loading }),
        ),
    ),
    refs.length > 0 &&
      h(
        "div",
        { className: "line foot" },
        button(`Add ${refs.length} to chat`, () => add(refs), { className: "action" }),
        button("Clear", () => select({})),
      ),
    message &&
      h(
        "div",
        { role: "status", className: "line foot sub" },
        message,
        button("Dismiss", () => setMessage(""), { className: "push" }),
      ),
  );
}
function Pane({ ctx }) {
  const sid = useValue(state.focusedStoredSessionId),
    runtime = useValue(state.focusedSessionId);
  const owner = useValue(state.focusedSessionOwner),
    connection = useValue(state.connectionId);
  const profile = useValue(gatewayProfile),
    gateway = useValue(state.gateway);
  const key = JSON.stringify([connection, profile, sid]);
  if (
    !sid ||
    !owner ||
    !connection ||
    owner.connectionId !== connection ||
    owner.profile !== profile ||
    gateway !== "open"
  ) {
    return h(
      "p",
      { style: { padding: 18 } },
      !sid
        ? "Open a chat to see its previews."
        : "Connect to the chat’s own profile to review its previews.",
    );
  }
  return h(Feed, {
    key: key + ":" + runtime,
    ctx,
    scope: { sid, runtime, connection, profile, key },
  });
}
export default {
  id: ID,
  name: "Dailies",
  register(ctx) {
    ctx.register({
      id: "feed",
      area: "panes",
      title: "Dailies",
      data: { placement: "right", width: "420px" },
      render: () => h(Pane, { ctx }),
    });
    ctx.register({
      id: "open",
      area: PALETTE_AREA,
      data: { id: "dailies.open", label: "Open Dailies", run: () => host.revealPane(ID + ":feed") },
    });
  },
};
