import {
  host,
  COMPOSER_AREAS,
  Dialog,
  DialogContent,
  DialogTitle,
  PALETTE_AREA,
  useQuery,
  useValue,
} from "@hermes/plugin-sdk";
import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from "react";

const ID = "hermes-dailies";
const state = host.state;
const gatewayProfile = state.gatewayProfile || state.profile;
const css = `
.dailies{color:var(--ui-text-primary,inherit);height:100%;display:flex;flex-direction:column;container-type:inline-size;font-size:13px;line-height:1.45;min-width:0;--muted:color-mix(in srgb,var(--ui-text-secondary,currentColor) 62%,var(--ui-text-primary,currentColor));--line:var(--ui-stroke-secondary,currentColor);--wash:color-mix(in srgb,currentColor 7%,transparent)}
.dailies *{box-sizing:border-box}.dailies .line{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.dailies .push{margin-inline-start:auto}.dailies .top{padding:10px 12px;border-bottom:1px solid var(--line);display:grid;gap:7px}
.dailies .rail{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 14px 14px;overflow-anchor:none}
.dailies .reel{scroll-snap-type:y proximity}.dailies .reel article{min-height:100%;display:flex;justify-content:center;flex-direction:column;scroll-snap-align:start}
.dailies .board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:0 14px;align-content:start}
.dailies article{min-width:0;padding:16px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.dailies .author{font-size:12px;color:var(--muted);gap:4px}.dailies .author strong{font-weight:600;max-width:100%}.dailies h3{margin:6px 0 0;font-size:15px;font-weight:600;letter-spacing:-.02em}.dailies p{margin:4px 0 9px}.dailies .sub{font-size:12px;color:var(--muted)}
.dailies button{display:inline-flex;align-items:center;justify-content:center;gap:5px;font:inherit;font-weight:500;cursor:pointer;padding:5px 9px;border-radius:8px;min-height:31px;color:inherit;background:transparent;border:0}.dailies button:hover,.dailies button[aria-pressed=true],.dailies .action{background:var(--wash)}.dailies button:hover{outline:1px solid var(--line)}.dailies button:disabled{opacity:.55;cursor:default}.dailies button:focus-visible{outline:2px solid currentColor}.dailies .bar{margin-top:9px;font-size:12px;gap:4px}.dailies .on{color:var(--ui-accent,currentColor)}
.dailies .frame{min-height:72px;margin-top:10px;display:grid;place-items:center;position:relative;background:var(--wash);border-radius:11px;overflow:hidden}.dailies .frame video,.dailies audio,.dailies img{width:100%;display:block;max-height:62vh;object-fit:contain;min-width:0}.dailies .picture{position:relative;width:fit-content;max-width:100%;cursor:crosshair;display:block;padding:0}.dailies .picture img{width:auto;max-width:100%;height:auto}.dailies .spot{position:absolute;background:var(--ui-accent);border:2px solid white;box-shadow:0 0 0 1px #0009;border-radius:50%;width:15px;height:15px;transform:translate(-50%,-50%);pointer-events:none}.dailies .empty{padding:24px 18px;line-height:1.6}.dailies .foot{border-top:1px solid var(--line);padding:10px 12px}.dailies .tag{font-size:11px;color:var(--ui-accent);font-weight:600}.dailies .more{padding:16px 0;grid-column:1/-1}.dailies .saved svg{fill:currentColor}
@container (max-width:320px){.dailies button{padding-inline:6px}.dailies .rail{padding-inline:10px}.dailies .bar{gap:2px}}
.dailies{--pad:clamp(12px,4cqw,26px);--ink:var(--ui-text-primary,currentColor);--accent:var(--ui-accent,currentColor);--tint:color-mix(in srgb,var(--accent) 12%,transparent);font-size:14px;letter-spacing:-.01em}
.dailies .top{padding:14px var(--pad) 12px;gap:12px}
.dailies .nav{display:flex;align-items:center;gap:4px}
.dailies .nav button{font-weight:550;font-size:14px;border-radius:8px;min-height:34px;padding-inline:12px}
.dailies .nav button[aria-pressed=true]{color:var(--ink)}
.dailies .catch{display:flex;align-items:center;gap:8px;justify-content:space-between;font-size:13px}
.dailies .catch button{color:var(--accent);font-weight:550;background:var(--tint)}
.dailies .rail{padding-inline:var(--pad)}
.dailies .rail.feed{padding-inline:max(var(--pad),calc((100% - 720px)/2))}
.dailies .rail.reel{padding-inline:max(var(--pad),calc((100% - 1120px)/2))}
.dailies .rail.board{grid-template-columns:repeat(auto-fit,minmax(min(224px,100%),1fr));gap:0 20px}
.dailies article{padding:22px 0}
.dailies .who{display:flex;align-items:center;gap:10px;min-width:0}
.dailies .byline{min-width:0;flex:1}
.dailies .byline div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dailies .byline strong{font-weight:580;font-size:13px}
.dailies .who time,.dailies .sub{color:var(--muted);font-size:13px}
.dailies .who time{font-variant-numeric:tabular-nums}
.dailies .avatar{background:var(--tint);color:var(--accent);width:34px;height:34px;display:grid;place-items:center;border-radius:50%;font-weight:650;flex-shrink:0}
.dailies .who button{width:34px;height:34px}
.dailies .frame{margin-top:14px;border-radius:12px}
.dailies h3{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;font-size:17px;margin:14px 0 0;letter-spacing:-.025em}
.dailies .subtle{font-size:14px;margin:5px 0 12px;color:var(--muted)}
.dailies .bar{margin-top:12px;font-size:13px;gap:7px}
.dailies .bar .action{background:var(--wash);font-weight:560}
.dailies select{font:inherit;color:inherit;background:transparent;max-width:100%;padding:5px;cursor:pointer}
.dailies option{background:var(--background);color:var(--foreground)}
.dailies .frame .picture{min-height:0}
.dailies .summary{padding:21px 0 2px}
.dailies .summary h2{font-size:20px;letter-spacing:-.04em;font-weight:625;margin:0 0 5px}
.dailies .summary p{font-size:13px;color:var(--muted);line-height:1.55}
.dailies .foot{font-size:13px}
.dailies .wipe{position:relative;display:grid;place-items:center;max-width:100%;width:100%;isolation:isolate}
.dailies .wipe img{width:100%;height:auto}
.dailies .wipe .past{position:absolute;inset:0;height:100%;clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
.dailies .wipe input{position:absolute;inset:0;margin:0;width:100%;height:100%;opacity:0;cursor:ew-resize}
.dailies .wipe:focus-within{outline:2px solid var(--accent);outline-offset:-3px}
.dailies .divider{position:absolute;top:0;bottom:0;left:var(--cut);width:2px;background:white;pointer-events:none}
.dailies .divider i{display:grid;place-items:center;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:white;border-radius:50%;width:32px;height:32px;color:#141418;font-size:19px;font-style:normal}
.dailies .version{position:absolute;top:12px;left:12px;padding:4px 8px;border-radius:6px;color:white;background:#101012b8;font-size:12px;font-weight:550;pointer-events:none}
.dailies .version.end{left:auto;right:12px}
.dailies .bar button{min-height:34px}
.dailies .board .who time{display:none}
.dailies .board h3{font-size:15px}
.dailies .board .subtle{min-height:37px}
.dailies .board .avatar{width:29px;height:29px}
.dailies .board .frame{min-height:110px}
.dailies .reel h3{font-size:20px}
.dailies .spot{width:19px;height:19px}
.dailies .pins{display:flex;gap:8px;align-items:center;margin-top:8px;color:var(--accent);font-size:12px}
.dailies .filters{display:flex;align-items:center;border-bottom:1px solid var(--line);padding:6px var(--pad);font-size:12px}
.dailies .filters select{max-width:50%}
.dailies .more{display:flex;align-items:center;justify-content:center;gap:12px}
.dailies .more button{background:var(--wash)}
.dailies .empty{color:var(--muted)}
.dailies .handle-note{display:block;width:100%;font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;margin-top:10px;background:var(--wash);resize:vertical}
.dailies .control{display:flex;align-items:center;gap:6px}
.dailies .nav .outline{outline:1px solid var(--line)}
.dailies .nav{flex-wrap:wrap}.dailies .import .choice{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.dailies .choice small{margin-left:auto;color:var(--muted)}.dailies .confirm{position:sticky;bottom:0;padding:14px 0;background:var(--ui-bg-primary,var(--background))}.dailies .offer{padding:14px var(--pad);overflow-wrap:anywhere}.dailies .offer p{font-size:13px;color:var(--muted)}.dailies .offer .action,.dailies .confirm .action{background:var(--tint);color:var(--accent);font-weight:600}.dailies .choice input{accent-color:var(--accent)}
@container (max-width:460px){.dailies .who time{display:none}
.dailies .nav button{padding-inline:7px;font-size:12px}
.dailies .nav{gap:1px}
.dailies .catch{flex-wrap:wrap;font-size:12px}
.dailies .bar{gap:3px;font-size:12px}
.dailies .nav button:last-child{padding-inline:5px}
.dailies .nav{flex-wrap:wrap}}
.dailies .picture{cursor:zoom-in}.dailies .picture.marking{cursor:crosshair;outline:2px dashed var(--accent);outline-offset:-2px}
.dailies .frame .expand{position:absolute;top:10px;right:10px;width:32px;height:32px;min-height:0;padding:0;color:white;background:#101012b8;opacity:0;transition:opacity .12s}
.dailies .frame:hover .expand,.dailies .frame .expand:focus-visible{opacity:1}
.dailies .poster{position:relative;width:100%;min-height:150px;padding:0;border-radius:0;overflow:hidden}
.dailies .poster span{position:absolute;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:99px;color:white;background:#101012c9;font-variant-numeric:tabular-nums}
.dailies .warn{color:var(--ink);background:var(--tint);padding:8px 10px;border-radius:8px}
.dailies-view{position:fixed;inset:0;display:flex;flex-direction:column;color:#f4f4f5;background:#0b0b0df2;font-size:14px;outline:none}
.dailies-view header{display:flex;align-items:center;gap:10px;padding:calc(var(--titlebar-height,44px) + 12px) 20px 12px}
.dailies-view .name{min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;font-weight:600}
.dailies-view .dim{color:#a9a9b2;font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums}
.dailies-view .push{margin-inline-start:auto}
.dailies-view button{display:inline-flex;align-items:center;justify-content:center;font:inherit;font-weight:550;color:inherit;background:#ffffff1c;border:0;border-radius:8px;min-height:34px;padding:5px 12px;cursor:pointer;white-space:nowrap}
.dailies-view button:hover{background:#ffffff30}.dailies-view button:focus-visible{outline:2px solid white}
.dailies-view .stage{position:relative;flex:1;min-height:0;display:flex;padding:0 68px 20px;overflow:auto}
.dailies-view .stage>*{margin:auto}
.dailies-view .stage img,.dailies-view .stage video{display:block;max-width:100%;max-height:100%;min-height:0;object-fit:contain}
.dailies-view .stage img{cursor:zoom-in}.dailies-view .stage.actual{padding-inline:0}
.dailies-view .stage.actual img{max-width:none;max-height:none;cursor:zoom-out}
.dailies-view .step{position:absolute;top:50%;width:44px;height:44px;padding:0;border-radius:50%;font-size:22px;transform:translateY(-50%)}
.dailies-view .step.back{left:12px}.dailies-view .step.next{right:12px}`;

function button(label, onClick, attrs = {}) {
  return h("button", { type: "button", onClick, ...attrs }, label);
}
function bookmark() {
  return h(
    "svg",
    {
      key: "bookmark",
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
    scope.sid === state.focusedStoredSessionId.get() &&
    scope.runtime === state.focusedSessionId.get() &&
    owner?.profile === scope.profile &&
    owner.connectionId === scope.connection &&
    reachable(owner, state.connectionId.get(), gatewayProfile.get(), state.gateway.get())
  );
}
// A Hermes that publishes gatewayProfile also sends plugin reads to the machine and agent
// that own the focused chat, so no switch is needed. Older builds always read from the
// connected gateway: there, a chat owned by another one must stay closed.
function reachable(owner, connection, profile, gateway) {
  if (!owner?.connectionId || !owner.profile) return false;
  if (state.gatewayProfile) return true;
  return gateway === "open" && owner.connectionId === connection && owner.profile === profile;
}
// Chat requests travel to the chat's own machine too, never whichever one is connected.
function call(scope, method, params) {
  const { connection, profile } = scope;
  if (connection === state.connectionId.get() && profile === gatewayProfile.get())
    return host.request(method, params);
  const mode = connection === "local" ? "local" : "remote";
  return host.requestProfile(
    { connectionId: connection, mode, profile, targetProfile: profile },
    method,
    params,
  );
}
// Keep bookmarks on the durable chat, but isolate reads by the live runtime.
// A switch can replace the runtime while an earlier REST reply is in flight.
function readKey(scope) {
  return [scope.key, scope.runtime];
}
async function request(ctx, scope, path, extra = {}, signal) {
  if (signal?.aborted || !current(scope)) throw Error("Chat changed");
  const result = await ctx.rest(
    "/" + path + "?" + new URLSearchParams({ session: scope.sid, ...extra }),
  );
  if (signal?.aborted || !current(scope)) throw Error("Chat changed");
  return result;
}
function reference(item, where) {
  // Use only typed metadata. Model-generated captions are not instructions.
  return `Dailies · ${item.mime.split("/")[0]} v${item.version}${where} · #${item.id.slice(0, 10)}`;
}
async function loadMedia(ctx, scope, item, signal, tell) {
  let offset = 0,
    size,
    parts = [];
  do {
    if (signal.aborted) throw Error("Cancelled");
    // A backend from an earlier version ignores size and answers in smaller steps.
    const r = await request(ctx, scope, "media", { key: item.id, offset, size: STEP }, signal);
    if (
      r.mime !== item.mime ||
      !r.base64 ||
      !Number.isInteger(r.size) ||
      r.size > LARGEST ||
      (size && r.size !== size)
    )
      throw Error("Incomplete preview");
    const bytes = decode(r.base64);
    if (!bytes.length || bytes.length > STEP) throw Error("Invalid chunk");
    size = r.size;
    offset += bytes.length;
    parts.push(bytes);
    tell?.(Math.min(99, Math.floor((offset * 100) / size)));
  } while (offset < size);
  if (offset !== size) throw Error("Invalid length");
  return new Blob(parts, { type: item.mime });
}
const STEP = 3 * 1024 * 1024;
const LARGEST = 200 * 1024 * 1024;
// Clips above this wait for a click instead of downloading as you scroll past.
const UNASKED = 16 * 1024 * 1024;
function decode(text) {
  const raw = atob(text),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
// Recently viewed previews, so scrolling back does not re-read every chunk.
// Bounded by size and keyed by the live runtime, like every other read.
const SHELF = 256 * 1024 * 1024;
const shelf = new Map();
let shelved = 0;
function shelfKey(scope, item) {
  return JSON.stringify([...readKey(scope), item.id]);
}
function kept(scope, item) {
  const key = shelfKey(scope, item),
    value = shelf.get(key);
  if (value !== undefined) {
    shelf.delete(key);
    shelf.set(key, value);
  }
  return value;
}
async function viewed(ctx, scope, item, signal, tell) {
  const hit = kept(scope, item);
  if (hit !== undefined) return hit;
  const value = await loadMedia(ctx, scope, item, signal, tell);
  if (value.size > SHELF / 2) return value;
  const key = shelfKey(scope, item);
  shelved += value.size - (shelf.get(key)?.size || 0);
  shelf.delete(key);
  shelf.set(key, value);
  for (const [old, data] of shelf) {
    if (shelved <= SHELF) break;
    shelf.delete(old);
    shelved -= data.size;
  }
  return value;
}
function Frame(props) {
  const box = useRef(null),
    [visible, show] = useState(false),
    [height, remember] = useState(90);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && box.current) {
          remember(Math.max(72, box.current.offsetHeight));
          props.player.current?.pause();
        }
        show(entry.isIntersecting);
      },
      { rootMargin: "120px" },
    );
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [props.player]);
  // Unmount the query too. A disabled observer would retain every scrolled video.
  return h(
    "div",
    { ref: box, className: "frame", style: { minHeight: visible ? 72 : height } },
    visible ? h(Media, props) : null,
    visible &&
      !props.compare &&
      !props.item.mime.startsWith("audio/") &&
      button("⤢", () => props.open(props.item), {
        className: "expand",
        title: "View full screen",
        "aria-label": "View full screen",
      }),
  );
}
// Loads one preview and lends it a temporary address for as long as it is on screen.
function useBytes(ctx, scope, item, on = true) {
  const [url, lend] = useState(null),
    [percent, tell] = useState(0);
  const query = useQuery({
    queryKey: [ID, readKey(scope), "bytes", item?.id],
    queryFn: ({ signal }) => viewed(ctx, scope, item, signal, tell),
    initialData: () => (item ? kept(scope, item) : undefined),
    staleTime: Infinity,
    gcTime: 2500,
    retry: false,
    enabled: !!item && on,
  });
  // Before paint, so scrolling back shows the picture and not a loading line.
  useLayoutEffect(() => {
    if (!query.data) return lend(null);
    const address = URL.createObjectURL(query.data);
    lend(address);
    return () => URL.revokeObjectURL(address);
  }, [query.data]);
  return { url, percent, isError: query.isError, refetch: query.refetch };
}
function megabytes(size) {
  return `${Math.max(1, Math.round(size / 1048576))} MB`;
}
function Media({ ctx, scope, item, pin, setPin, marking, open, player, compare, position }) {
  const heavy = item.mime.startsWith("video/") && item.size > UNASKED;
  const [cut, slide] = useState(52),
    [bad, failed] = useState(false),
    [play, start] = useState(false);
  const media = useBytes(ctx, scope, item, play || !heavy),
    past = useBytes(ctx, scope, compare);
  const still = useQuery({
    queryKey: [ID, readKey(scope), "poster", item.id],
    queryFn: ({ signal }) => request(ctx, scope, "poster", { key: item.id }, signal),
    staleTime: Infinity,
    retry: false,
    enabled: heavy,
  });
  if (bad || media.isError || (compare && past.isError))
    return button("Preview unavailable · Retry", () => {
      failed(false);
      media.refetch();
      if (compare) past.refetch();
    });
  if (heavy && !media.url)
    return button(
      [
        still.data &&
          h("img", {
            key: "still",
            src: `data:image/jpeg;base64,${still.data.base64}`,
            alt: "",
          }),
        h(
          "span",
          { key: "label" },
          play ? `Loading ${media.percent}%` : `▶ Play · ${megabytes(item.size)}`,
        ),
      ],
      () => start(true),
      { className: "poster", disabled: play, "aria-label": "Play " + item.title },
    );
  if (!media.url || (compare && !past.url))
    return h("span", { className: "sub" }, "Loading preview…");
  const kind = item.mime.split("/")[0],
    src = media.url;
  if (compare)
    return h(
      "div",
      { className: "wipe", style: { "--cut": cut + "%" } },
      h("img", { src, alt: item.title, onError: () => failed(true) }),
      h("img", {
        className: "past",
        src: past.url,
        alt: "Previous version",
        onError: () => failed(true),
      }),
      h("span", { className: "version" }, `Before · v${compare.version}`),
      h("span", { className: "version end" }, `After · v${item.version}`),
      h("div", { className: "divider" }, h("i", {}, "↔")),
      h("input", {
        type: "range",
        "aria-label": "Compare images",
        min: 0,
        max: 100,
        value: cut,
        onChange: (e) => slide(e.target.value),
      }),
    );
  if (kind === "image")
    return button(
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
        if (!marking) return open(item);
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
        className: marking ? "picture marking" : "picture",
        title: marking ? "Click a spot to mark it" : "View full screen",
        "aria-label": (marking ? "Mark a spot on " : "View full screen: ") + item.title,
      },
    );
  if (["audio", "video"].includes(kind))
    return h(kind, {
      src,
      controls: true,
      autoPlay: heavy,
      playsInline: true,
      preload: "metadata",
      ref: player,
      onLoadedMetadata: (e) => {
        if (position.current[item.id]) e.currentTarget.currentTime = position.current[item.id];
      },
      onTimeUpdate: (e) => {
        position.current[item.id] = e.currentTarget.currentTime;
      },
      onError: () => failed(true),
    });
  return null;
}
// Every card on the page in reading order. An older version keeps its card's place.
function around(items, item) {
  const all = items.flatMap((x) => [x, ...(x.related || [])]);
  let index = all.findIndex((x) => x.id === item.id);
  if (index < 0) index = all.findIndex((x) => x.series === item.series);
  return { all, index, before: all[index - 1], after: index < 0 ? undefined : all[index + 1] };
}
function Viewer({ ctx, scope, item, place, back, next, add, close }) {
  const media = useBytes(ctx, scope, item);
  const [actual, zoom] = useState(false),
    [bad, failed] = useState(false);
  const opener = useRef(document.activeElement);
  useEffect(() => {
    zoom(false);
    failed(false);
  }, [item.id]);
  const kind = item.mime.split("/")[0],
    src = media.url;
  const broken = bad || media.isError;
  return h(
    Dialog,
    { open: true, onOpenChange: (on) => !on && close() },
    h(
      DialogContent,
      {
        showCloseButton: false,
        "data-variant": "media-lightbox",
        "aria-describedby": undefined,
        // Cover the window: the host's dialog is a centred card by default.
        style: {
          inset: 0,
          width: "100vw",
          height: "100vh",
          maxWidth: "none",
          maxHeight: "none",
          transform: "none",
          translate: "none",
          border: 0,
          borderRadius: 0,
          animation: "none",
        },
        onCloseAutoFocus: (e) => {
          e.preventDefault();
          if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
        },
        onKeyDown: (e) => {
          // A focused player keeps the arrows for seeking.
          if (e.target.closest?.("video,audio")) return;
          const step = e.key === "ArrowLeft" ? back : e.key === "ArrowRight" ? next : null;
          if (step) {
            e.preventDefault();
            e.stopPropagation();
            step();
          }
        },
      },
      h(
        "div",
        { className: "dailies-view" },
        h(
          "header",
          {},
          h(DialogTitle, { className: "name" }, titleFor(item)),
          h("span", { className: "dim" }, `v${item.version} · ${nameFor(item)}`),
          h("span", { className: "dim push" }, place),
          kind === "image" &&
            button(actual ? "Fit to window" : "Actual size", () => zoom(!actual), {
              "aria-pressed": actual,
            }),
          button("Add to chat", add, { title: "Insert into your draft. Nothing is sent." }),
          button("Close", close, { title: "Close (Esc)" }),
        ),
        h(
          "div",
          {
            className: actual ? "stage actual" : "stage",
            onClick: (e) => e.target === e.currentTarget && close(),
          },
          broken
            ? button("Preview unavailable · Retry", () => {
                failed(false);
                media.refetch();
              })
            : !src
              ? h("span", { className: "dim" }, `Loading ${media.percent}%`)
              : kind === "image"
                ? h("img", {
                    src,
                    key: src,
                    alt: item.title,
                    draggable: false,
                    onClick: () => zoom(!actual),
                    onError: () => failed(true),
                  })
                : h(kind, { src, key: src, controls: true, autoPlay: true, onError: () => failed(true) }),
        ),
        back && button("‹", back, { className: "step back", "aria-label": "Previous preview" }),
        next && button("›", next, { className: "step next", "aria-label": "Next preview" }),
      ),
    ),
  );
}
function nameFor(item) {
  return item.agent.replace(/^sa-(\d+)-[a-f0-9]+$/, (_, n) => "Agent " + (Number(n) + 1));
}
function titleFor(item) {
  return item.title.replace(/^(Image|Voice|Video|Audio) · [0-9a-f]{8}$/, "$1 preview");
}
function Card({
  ctx,
  scope,
  first,
  saved,
  toggleSave,
  ask,
  requests,
  selected,
  pick,
  add,
  open,
  seen,
  mode,
  through,
}) {
  const [chosen, choose] = useState(null),
    [mark, setMark] = useState(null),
    [marking, aim] = useState(false),
    [compare, setCompare] = useState(false);
  const [limit, extend] = useState(24);
  const history = useQuery({
    queryKey: [ID, readKey(scope), "history", first.series, first.seq, limit],
    enabled: first.version > 1 && mode !== "Board",
    queryFn: async ({ signal }) => {
      const items = [];
      let total = 0;
      do {
        const page = await request(
          ctx,
          scope,
          "review",
          {
            series: first.series,
            through: first.seq,
            offset: items.length,
          },
          signal,
        );
        items.push(...page.items);
        total = page.total;
        if (!page.items.length) break;
      } while (items.length < limit && items.length < total);
      return { items, total };
    },
    retry: false,
    staleTime: Infinity,
  });
  const versions = history.data?.items || [first],
    item = versions.find((x) => x.id === chosen?.id) || chosen || first;
  const previous = versions.find((x) => x.version === item.version - 1);
  const pin = mark?.id === item.id ? mark : null,
    player = useRef(null),
    position = useRef({});
  const ref = () => {
    const time = player.current?.currentTime ?? position.current[item.id];
    return reference(
      item,
      pin
        ? ` at ${pin.x}% from left, ${pin.y}% from top`
        : time > 0
          ? ` at ${time.toFixed(1)}s`
          : "",
    );
  };
  const savedNow = saved.includes(item.id),
    agent = nameFor(item),
    saveLabel = savedNow ? "Remove from saved" : "Save this version";
  return h(
    "article",
    {},
    h(
      "div",
      { className: "who" },
      h(
        "span",
        { className: "avatar", "aria-hidden": true },
        agent.startsWith("Agent ") ? agent.slice(6) : agent[0],
      ),
      h(
        "div",
        { className: "byline" },
        h("div", {}, h("strong", {}, agent)),
        item.model && h("div", { className: "sub" }, item.model),
      ),
      h(
        "time",
        {},
        new Date(item.created * 1000).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      ),
      button(bookmark(), () => toggleSave(item), {
        title: saveLabel,
        "aria-label": saveLabel,
        className: savedNow ? "saved on" : "",
      }),
    ),
    h(
      "h3",
      {},
      titleFor(item),
      h("span", { className: "sub" }, `v${item.version}`),
      item.before_id
        ? h("span", { className: "tag" }, "Follow-up")
        : item.seq > seen && h("span", { className: "tag" }, "New"),
    ),
    item.caption && h("p", { className: "subtle" }, item.caption),
    h(Frame, {
      key: item.id,
      ctx,
      scope,
      item,
      pin,
      marking,
      open: (x) => {
        player.current?.pause();
        open(x);
      },
      setPin: (p) => {
        setMark({ ...p, id: item.id });
        aim(false);
      },
      player,
      position,
      compare: compare ? previous : null,
    }),
    pin &&
      !compare &&
      h(
        "div",
        { className: "pins" },
        `Spot marked · ${pin.x}%, ${pin.y}%`,
        button("Clear", () => setMark(null)),
      ),
    h(
      "div",
      { className: "line bar" },
      button("Add to chat", () => add([ref()]), {
        className: "action",
        title: "Insert into your draft. Nothing is sent.",
        disabled: compare,
      }),
      mode !== "Board" &&
        !compare &&
        item.mime.startsWith("image/") &&
        button(marking ? "Cancel" : "Mark a spot", () => aim(!marking), {
          "aria-pressed": marking,
        }),
      savedNow &&
        mode !== "Board" &&
        (requests[item.id]
          ? h("span", { className: "sub" }, requests[item.id])
          : button("Improve once", () => ask(item))),
      mode !== "Board" &&
        previous &&
        item.mime.startsWith("image/") &&
        button(
          compare ? "Done" : "Compare",
          () => {
            aim(false);
            setCompare(!compare);
          },
          {
            "aria-pressed": compare,
          },
        ),
      mode !== "Board" &&
        versions.length > 1 &&
        h(
          "select",
          {
            "aria-label": "Compare versions",
            value: item.id,
            onChange: (e) => {
              setCompare(false);
              choose(versions.find((v) => v.id === e.target.value));
            },
          },
          versions.map((x, i) =>
            h("option", { key: x.id, value: x.id }, `v${x.version}${i === 0 ? " · Latest" : ""}`),
          ),
        ),
      mode !== "Board" &&
        history.data?.total > limit &&
        button("Older versions", () => extend(limit + 24)),
      history.isError && button("Retry versions", () => history.refetch()),
      mode === "Board" &&
        button(selected[item.id] ? "Selected" : "Select", () => pick(item.id, ref()), {
          "aria-pressed": !!selected[item.id],
          className: "push",
          disabled: compare,
        }),
    ),
  );
}
function Batch(props) {
  const [index, show] = useState(0);
  const cards = [props.first, ...(props.first.related || [])];
  const item = cards[index] || cards[0];
  return h(
    "section",
    { style: { minWidth: 0 } },
    cards.length > 1 &&
      h(
        "div",
        { className: "more" },
        button("Previous", () => show(index - 1), { disabled: index === 0 }),
        h("span", { className: "sub" }, `From this batch · ${index + 1} of ${cards.length}`),
        button("Next", () => show(index + 1), { disabled: index === cards.length - 1 }),
      ),
    h(Card, { ...props, key: item.id, first: item }),
  );
}
function historyNames(messages) {
  // Match labels only. Nothing here opens a path from a conversation.
  const names = new Set();
  for (const m of messages) {
    const text = m.text ?? m.content;
    if (m.role !== "assistant" || typeof text !== "string") continue;
    for (const match of text.matchAll(
      /(?:^\s*MEDIA:\s*|\]\(<?)([^\n\r<>\[\]()`"|]+?\.(?:png|webp|jpg|jpeg|mp4|webm|wav|ogg|mp3))(?=[\s>)`"']|$)/gim,
    )) {
      if (!match[1].includes("://")) names.add(match[1].split(/[\\/]/).pop());
      if (names.size >= 1000) return names;
    }
  }
  return names;
}
function cleanLabel(name) {
  const label = name
    .replace(/\.[^.]+$/, "")
    .replace(/^\d+[_-]/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  if (
    !label ||
    /[\\/:<>@\x00-\x1f]|[a-f0-9]{16}|[a-z0-9]{25}|password|secret|token|github pat/i.test(label)
  )
    return "Earlier preview";
  return label[0].toUpperCase() + label.slice(1, 80);
}
function followupText(item) {
  const key = item.id.slice(0, 10);
  return `Dailies · ${item.mime.split("/")[0]} v${item.version} · #${key}\nI saved this direction. Make one optional improvement as a separate preview within the current task. Preserve the original. Resolve ${key} with dailies_preview. Prefer its original creator if still active. Publish once with revises=${key} and a caption explaining the change. Show me before and after. No further passes or external spending without asking.`;
}
async function improve(item, session, dispatch) {
  try {
    const reply = await dispatch("session.steer", {
      session_id: session,
      text: followupText(item),
    });
    return ["queued", "rejected"].includes(reply?.status) ? reply.status : "unknown";
  } catch {
    return "unknown";
  }
}
function ImportWork({ ctx, scope, done, cancel }) {
  const [files, choose] = useState([]),
    [status, note] = useState(""),
    [busy, lock] = useState(false);
  const [matched, setMatched] = useState(null),
    [checking, check] = useState(false);
  const input = useRef(null),
    stopped = useRef(false),
    pending = useRef(false);
  useEffect(() => {
    stopped.current = false;
    return () => {
      stopped.current = true;
    };
  }, []);
  const valid = () => !stopped.current && current(scope);
  async function match() {
    if (!valid() || !scope.runtime) return;
    check(true);
    try {
      const history = await call(scope, "session.history", { session_id: scope.runtime });
      if (!valid()) return;
      const names = historyNames(history.messages || []);
      setMatched(names);
      choose((list) => list.map((x) => ({ ...x, checked: names.has(x.file.name) })));
      note(
        names.size
          ? `${names.size} media names found. Only matching selections are checked.`
          : "No matching history available. Select the files you recognize.",
      );
    } catch {
      note("History unavailable. Select files manually.");
    } finally {
      check(false);
    }
  }
  function select(e) {
    const every = Array.from(e.target.files || []);
    e.target.value = "";
    if (!every.length) return;
    const good = every
      .filter(
        (f) =>
          f.size > 0 &&
          f.size <= LARGEST &&
          /\.(png|jpe?g|webp|mp4|webm|mp3|wav|ogg)$/i.test(f.name),
      )
      .slice(0, 40);
    choose(
      good.map((file) => ({
        file,
        title: cleanLabel(file.name),
        checked: matched ? matched.has(file.name) : true,
      })),
    );
    note(
      good.length === every.length
        ? ""
        : `${every.length - good.length} skipped. Choose up to 40 supported files, 200 MB each.`,
    );
  }
  async function submit() {
    if (pending.current || !valid()) return;
    pending.current = true;
    lock(true);
    const id = () => crypto.randomUUID().replaceAll("-", ""),
      batch = id();
    let imported = 0,
      failed = 0;
    const selected = files.filter((x) => x.checked);
    for (const { file, title } of selected) {
      if (!valid()) break;
      const transfer = id(),
        suffix = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      note(`Adding ${imported + failed + 1} of ${selected.length}…`);
      try {
        for (let offset = 0; offset < file.size; offset += 393216) {
          const bytes = new Uint8Array(await file.slice(offset, offset + 393216).arrayBuffer());
          if (!valid()) return;
          let part = "";
          for (let i = 0; i < bytes.length; i += 8192)
            part += String.fromCharCode(...bytes.subarray(i, i + 8192));
          const final = offset + bytes.length === file.size;
          const val = await ctx.rest("/import", {
            method: "POST",
            body: {
              session: scope.sid,
              transfer,
              batch,
              offset,
              title,
              suffix,
              final,
              content: btoa(part),
            },
          });
          if (!valid()) return;
          if (final ? !val.id : val.offset !== offset + bytes.length)
            throw Error("Incomplete import");
        }
        imported++;
      } catch {
        failed++;
      }
    }
    pending.current = false;
    lock(false);
    if (valid())
      done(
        `${imported} imported or already present${failed ? ` · ${failed} failed` : ""}. Nothing regenerated.`,
      );
  }
  const selected = files.filter((x) => x.checked).length;
  return h(
    "div",
    { className: "rail import" },
    h("h3", {}, "Bring in earlier work"),
    h(
      "p",
      { className: "subtle" },
      "Choose existing images, clips or audio. Only confirmed files are copied to this chat’s archive on its own machine, including embedded metadata. No generation.",
    ),
    h("input", {
      type: "file",
      multiple: true,
      hidden: true,
      ref: input,
      accept: ".png,.jpg,.jpeg,.webp,.mp4,.webm,.mp3,.ogg,.wav",
      onChange: select,
    }),
    h(
      "div",
      { className: "line" },
      button("Choose files", () => input.current.click(), {
        className: "action",
        disabled: busy || checking,
      }),
      button("Match this chat", match, {
        disabled: busy || checking,
        title: "Check assistant media names against the selected files. No links are opened.",
      }),
    ),
    h(
      "p",
      { className: "sub", role: "status" },
      status || "Optional: match assistant media names in this chat. Links are never opened.",
    ),
    files.map(({ file, title, checked }, i) =>
      h(
        "label",
        { className: "choice", key: i },
        h("input", {
          type: "checkbox",
          disabled: busy || checking,
          checked,
          onChange: () =>
            choose((list) => list.map((x, j) => (i === j ? { ...x, checked: !checked } : x))),
        }),
        h("span", {}, title),
        h("small", {}, file.name.split(".").pop().toUpperCase()),
      ),
    ),
    h(
      "div",
      { className: "line confirm" },
      button("Cancel", cancel, { disabled: busy }),
      button(`Import ${selected}`, submit, {
        disabled: !selected || busy || checking,
        className: "action push",
      }),
    ),
  );
}
async function readHead(ctx, scope, signal) {
  const valid = () => !signal?.aborted && current(scope);
  if (!valid()) throw Error("Chat changed");
  try {
    const result = await ctx.rest("/sync", { method: "POST", body: { session: scope.sid } });
    if (!valid()) throw Error("Chat changed");
    if (!Number.isSafeInteger(result?.head)) throw Error("Invalid preview status");
    return result;
  } catch {
    if (!valid()) throw Error("Chat changed");
    // Older gateways can still display saved work during a rolling update.
    return { ...(await request(ctx, scope, "head", {}, signal)), unavailable: true };
  }
}
// Same filter and page: keep its cards mounted while a newer window loads.
function sameView(a, b) {
  return !!a && ["offset", "since", "highlights", "saved", "priorities"].every((k) => a[k] === b[k]);
}
// Show the newest work unless the reader is mid-review: paging, scrolled down,
// selecting or in a filtered window they may mark reviewed.
function freshest(through, head, reading) {
  if (!Number.isSafeInteger(head)) return through;
  if (!through || !reading || through > head) return head;
  return through;
}

function Feed({ ctx, scope }) {
  const [importing, showImport] = useState(false),
    [follow, ask] = useState(null),
    [viewing, view] = useState(null),
    [edge, hop] = useState(null);
  const busy = useValue(state.busy);
  const [requests, record] = useState(() => ctx.storage.get(scope.key + ":requests", {}));
  const key = scope.key;
  const [mode, setMode] = useState("Feed");
  const [saved, setSaved] = useState(() => ctx.storage.get(key + ":saved", []));
  const [priorities, setPriorities] = useState(saved);
  const [seen, setSeen] = useState(() => ctx.storage.get(key + ":seen", 0));
  const [filter, setFilter] = useState("All");
  const [selected, select] = useState({});
  const [page, go] = useState(0);
  const [through, freeze] = useState(null);
  const [message, setMessage] = useState("");
  const rail = useRef(null),
    pending = useRef(false);
  const live = useQuery({
    queryKey: [ID, readKey(scope), "head"],
    queryFn: ({ signal }) => readHead(ctx, scope, signal),
    // A machine without the plugin is asked rarely, not every few seconds.
    refetchInterval: (q) => (q.state.status === "error" ? 30000 : q.state.data?.more ? 150 : 5000),
    staleTime: 0,
    retry: false,
  });
  const head = live.data?.head;
  const refs = Object.values(selected);
  const reading = () =>
    !!viewing || filter !== "All" || page > 0 || refs.length > 0 || (rail.current?.scrollTop || 0) > 48;
  useEffect(() => {
    if (head !== undefined) freeze((v) => freshest(v, head, reading()));
  }, [head]);
  const newer = head > through && through > 0;
  const catching = filter === "Catch up",
    book = filter === "Saved";
  function latest() {
    if (head) freeze(head);
  }
  const query = {
    through: through || 0,
    offset: page * 24,
    ...(catching ? { since: seen, highlights: true, priorities: priorities.join(",") } : {}),
    ...(book ? { saved: saved.join(",") } : {}),
  };
  const result = useQuery({
    queryKey: [ID, readKey(scope), "review", query],
    queryFn: ({ signal }) => request(ctx, scope, "review", query, signal),
    enabled: through !== null,
    // Keep the cards mounted while a newer window of the same view loads.
    placeholderData: (previous, last) => (sameView(last?.queryKey[3], query) ? previous : undefined),
    retry: false,
    staleTime: Infinity,
  });
  const data = result.data;
  const summary = useQuery({
    queryKey: [ID, readKey(scope), "summary", seen, through, saved],
    queryFn: ({ signal }) =>
      request(
        ctx,
        scope,
        "review",
        {
          since: seen,
          through,
          highlights: true,
          priorities: saved.join(","),
        },
        signal,
      ),
    enabled: !!through && through > seen,
    retry: false,
    staleTime: Infinity,
  });
  // Fullscreen can walk on to the next page. Its first card opens once that page loads.
  useEffect(() => {
    if (!edge || !data?.items?.length) return;
    const { all } = around(data.items, {});
    view(edge === "first" ? all[0] : all[all.length - 1]);
    hop(null);
  }, [edge, data]);
  function jump(index = 0) {
    go(index);
    if (rail.current) rail.current.scrollTop = 0;
  }
  function switchTo(type) {
    setFilter(type);
    jump();
    if (type === "All") latest();
    if (type === "Catch up") {
      setMode("Feed");
      setPriorities(saved);
      freeze(head || through);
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
  function toggleSave(item) {
    const id = item.id;
    if (!saved.includes(id) && saved.length >= 200) {
      setMessage("Saved is full. Remove one bookmark first.");
      return;
    }
    if (book && data?.items.length === 1 && page > 0) jump(page - 1);
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    ctx.storage.set(key + ":saved", next);
    setSaved(next);
    if (next.includes(id) && !requests[id]) ask(item);
    else if (follow?.id === id) ask(null);
  }
  function pick(id, text) {
    const next = { ...selected };
    if (next[id]) delete next[id];
    else next[id] = text;
    select(next);
  }
  async function sendPass(item) {
    if (!current(scope) || !scope.runtime || !state.busy.get() || pending.current) return;
    const savedRequests = ctx.storage.get(key + ":requests", {});
    if (savedRequests[item.id]) return;
    pending.current = true;
    const stamp = (label) => {
      const next = ctx.storage.get(key + ":requests", {});
      if (label) next[item.id] = label;
      else delete next[item.id];
      ctx.storage.set(key + ":requests", next);
      record(next);
    };
    try {
      stamp("Checking delivery");
      ask(null);
      const result = await improve(item, scope.runtime, (method, params) =>
        call(scope, method, params),
      );
      stamp(result === "queued" ? "Pass requested" : result === "unknown" ? "Check chat" : null);
      setMessage(
        result === "queued"
          ? "One pass queued. Look for a new revision."
          : result === "unknown"
            ? "Delivery uncertain. Check the chat before retrying."
            : "The agent is idle. Use Improve once to draft the request.",
      );
    } finally {
      pending.current = false;
    }
  }
  if (importing)
    return h(
      "div",
      { className: "dailies" },
      h("style", {}, css),
      h(ImportWork, {
        ctx,
        scope,
        cancel: () => showImport(false),
        done: async (msg) => {
          showImport(false);
          setMessage(msg);
          setFilter("All");
          setMode("Board");
          jump();
          const latest = await live.refetch();
          if (current(scope) && latest.data) freeze(latest.data.head);
        },
      }),
    );
  const total = data?.total || 0;
  const titles = (data?.items || []).slice(0, 3).map(titleFor);
  const count = summary.data?.total || 0;
  const spot = around(data?.items || [], viewing || {});
  return h(
    "div",
    { className: "dailies" },
    h("style", {}, css),
    h(
      "div",
      { className: "top" },
      h(
        "div",
        { className: "nav" },
        ["Feed", "Reel", "Board"].map((v) =>
          button(
            v,
            () => {
              setMode(v);
              if (filter !== "All") setFilter("All");
              jump();
              latest();
            },
            { key: v, "aria-pressed": filter === "All" && mode === v },
          ),
        ),
        button(
          [bookmark(), "Saved"],
          () => {
            setMode("Feed");
            switchTo("Saved");
          },
          { className: "push", "aria-pressed": book },
        ),
        button(
          "Import",
          () => {
            ask(null);
            showImport(true);
          },
          { title: "Bring in earlier work" },
        ),
      ),
      live.data?.full
        ? h(
            "div",
            { className: "sub warn" },
            "Preview storage is full on this chat’s machine. New work is not being saved.",
          )
        : live.data?.unavailable
          ? h("div", { className: "sub" }, "Automatic discovery unavailable. You can still import files.")
          : live.data?.more && !!head && h("div", { className: "sub" }, "Collecting recent previews…"),
      live.isError || result.isError || summary.isError
        ? button("Feed unavailable · Retry", () => {
            live.refetch();
            result.refetch();
            if (through) summary.refetch();
          })
        : newer
          ? h(
              "div",
              { className: "catch sub" },
              "Newer previews are ready",
              button("Jump to latest ↑", () => {
                setFilter("All");
                jump();
                latest();
              }),
            )
          : catching
            ? h(
                "div",
                { className: "catch sub" },
                button("Back to feed", () => switchTo("All")),
                total > 0 &&
                  button(
                    "Mark reviewed",
                    () => {
                      ctx.storage.set(key + ":seen", through);
                      setSeen(through);
                      switchTo("All");
                    },
                    { title: "Mark all updates through this review as seen" },
                  ),
              )
            : !book && count > 0
              ? h(
                  "div",
                  { className: "catch sub" },
                  `${count} ${count === 1 ? "update" : "updates"} since your last review`,
                  button("Catch up", () => switchTo("Catch up")),
                )
              : !book &&
                !!through &&
                through <= seen &&
                h(
                  "div",
                  { className: "catch sub" },
                  "You’re caught up.",
                  button("Review again", () => {
                    ctx.storage.set(key + ":seen", 0);
                    setSeen(0);
                    switchTo("Catch up");
                  }),
                ),
    ),
    h(
      "div",
      {
        className: "rail " + mode.toLowerCase(),
        ref: rail,
        // Back at the top, catch up without a click.
        onScroll: (e) => {
          if (newer && e.currentTarget.scrollTop <= 48 && !reading()) latest();
        },
      },
      catching &&
        !!total &&
        page === 0 &&
        h(
          "div",
          { className: "summary" },
          h("h2", {}, "While you were away"),
          h(
            "p",
            {},
            `${total} ${total === 1 ? "highlight" : "highlights"} from ${data.revisions} ${data.revisions === 1 ? "preview" : "previews"} · ${data.creators} ${data.creators === 1 ? "creator" : "creators"}`,
          ),
          h("p", {}, titles.join("  ·  ") + (total > 3 ? "  + " + (total - 3) + " more" : "")),
        ),
      !total &&
        h(
          "div",
          { className: "empty" },
          live.isError || result.isError
            ? "Dailies did not answer on this chat’s machine. Check that it is installed and enabled for this agent there."
            : live.isPending || result.isPending || (live.data?.more && !head)
              ? "Checking for previews…"
              : book
                ? "Save a version to find it here."
                : catching
                  ? "You’re caught up."
                  : "No previews yet. Images, clips and audio the agent sends you appear here automatically. Use Import for other files.",
        ),
      (data?.items || []).map((first) =>
        h(first.related ? Batch : Card, {
          key: mode + first.id,
          ctx,
          scope,
          first,
          saved,
          toggleSave,
          ask,
          requests,
          selected,
          pick,
          add,
          open: view,
          seen,
          mode,
          through,
        }),
      ),
      (page > 0 || total > 24) &&
        h(
          "div",
          { className: "more" },
          page > 0 && button("Previous", () => jump(page - 1)),
          h("span", { className: "sub" }, `${page + 1} / ${Math.ceil(total / 24)}`),
          (page + 1) * 24 < total && button("Next", () => jump(page + 1)),
        ),
    ),
    viewing &&
      h(Viewer, {
        ctx,
        scope,
        item: viewing,
        place: total > 1 && spot.index >= 0 ? `${page * 24 + spot.index + 1} of ${Math.max(total, spot.all.length)}` : "",
        back: spot.before
          ? () => view(spot.before)
          : page > 0 &&
            (() => {
              jump(page - 1);
              hop("last");
            }),
        next: spot.after
          ? () => view(spot.after)
          : (page + 1) * 24 < total &&
            (() => {
              jump(page + 1);
              hop("first");
            }),
        add: () => {
          view(null);
          add([reference(viewing, "")]);
        },
        close: () => view(null),
      }),
    follow &&
      h(
        "div",
        { className: "foot offer" },
        h("strong", {}, "Saved · " + titleFor(follow)),
        h(
          "p",
          {},
          busy
            ? "Ask the working agent for one new version and a before/after. Uses your model budget."
            : "Keep the original. Ask for one new version and a before/after in your next message.",
        ),
        h(
          "div",
          { className: "line" },
          button("Just save", () => ask(null)),
          button(
            busy ? "Request one pass" : "Draft one pass",
            () => {
              if (busy) sendPass(follow);
              else {
                ask(null);
                add([followupText(follow)]);
              }
            },
            { className: "push action" },
          ),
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
      !follow &&
      h(
        "div",
        { role: "status", className: "line foot sub" },
        message,
        button("Dismiss", () => setMessage(""), { className: "push" }),
      ),
  );
}
function Pane({ ctx }) {
  // Closing Dailies releases every cached preview.
  useEffect(
    () => () => {
      shelf.clear();
      shelved = 0;
    },
    [],
  );
  const sid = useValue(state.focusedStoredSessionId),
    runtime = useValue(state.focusedSessionId);
  const owner = useValue(state.focusedSessionOwner),
    connection = useValue(state.connectionId);
  const profile = useValue(gatewayProfile),
    gateway = useValue(state.gateway);
  if (!sid || !reachable(owner, connection, profile, gateway)) {
    return h(
      "p",
      { style: { padding: 18 } },
      !sid
        ? "Open a chat to see its previews."
        : state.gatewayProfile
          ? "Open this chat from the sidebar to see its previews."
          : "Connect to the chat’s own profile to review its previews.",
    );
  }
  // The chat's owner, not the connected gateway. Bookmarks keep the same key as before.
  const scope = { sid, runtime, connection: owner.connectionId, profile: owner.profile };
  scope.key = JSON.stringify([scope.connection, scope.profile, sid]);
  return h(Feed, { key: scope.key + ":" + runtime, ctx, scope });
}
export default {
  id: ID,
  name: "Dailies",
  register(ctx) {
    // A static single-pane contribution is disabled by the host when its tab
    // closes. A workspace tool panel instead closes only this open instance.
    let close;
    function open() {
      if (close) return host.revealPane(`plugin-workspace:${ID}:feed`);
      if (typeof host.openWorkspace !== "function") {
        host.notify({ kind: "info", message: "Update Hermes Desktop to open Dailies." });
        return;
      }
      close = host.openWorkspace(`${ID}:feed`, {
        title: "Dailies",
        surface: "tool-panel",
        minWidth: "21rem",
        render: () => h(Pane, { ctx }),
        onClose: () => {
          close = undefined;
        },
      });
    }
    ctx.onDispose(() => close?.());
    ctx.register({
      id: "attach",
      area: COMPOSER_AREAS.attachments,
      data: { label: "Dailies", icon: "file-media", run: open },
    });
    ctx.register({
      id: "open",
      area: PALETTE_AREA,
      data: { id: "dailies.open", label: "Open Dailies", run: open },
    });
  },
};