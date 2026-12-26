/**
 * Remote control of a shared screen: who asked, who has control, and what may be played.
 *
 * Both sides of a call run one RemoteControlLink over a data channel of the call's own connection. The
 * sharer's side decides: input is passed on only between its own "granted" and "ended", and the Go side
 * (internal/remotecontrol) checks once more. What the viewer's side believes gives it no rights.
 */

export type RemoteInput = {
  t: "move" | "button" | "wheel" | "key" | "release";
  x?: number;
  y?: number;
  b?: number;
  d?: boolean;
  wx?: number;
  wy?: number;
  c?: string;
};

export type EndReason =
  | "taken-back" // by the sharer: a button, the banner or the shortcut
  | "released" // by the viewer
  | "share-ended"
  | "connection"
  | "failed"; // the sharer's computer could not start or keep it

export type ControlMessage =
  | { t: "hello"; canControl: boolean; screenAudio: boolean }
  | { t: "share"; controllable: boolean | null } // null: nothing is shared
  | { t: "ask" }
  | { t: "cancel" }
  | { t: "declined" }
  | { t: "granted"; id: string; asked: boolean }
  | { t: "ended"; id: string; reason: EndReason }
  | { t: "blocked"; on: boolean }
  | { t: "input"; id: string; events: RemoteInput[] };

export type SharerState = "none" | "asked" | "starting" | "granted";
export type ViewerState = "none" | "asking" | "controlling";

export type RemoteControlSnapshot = {
  /** The other side runs a version that can use a mouse and keyboard here. */
  peerCanControl: boolean;
  /** The other side can play the computer's sound next to the voice. */
  peerPlaysScreenAudio: boolean;
  sharer: SharerState;
  hotkey: string;
  viewer: ViewerState;
  /** Whether the screen shared by the other side can be controlled; null while nothing is shared. */
  remoteControllable: boolean | null;
  /** While controlling: Windows on the other computer refuses input now. */
  blocked: boolean;
};

export type ControlNotice =
  | { kind: "asked" }
  | { kind: "ask-expired" }
  | { kind: "declined" }
  | { kind: "granted"; asked: boolean }
  | { kind: "start-failed"; error: string }
  | { kind: "ended"; side: "sharer" | "viewer"; reason: EndReason };

type NativeStart = { token: string; hotkey: string; error: string };

export type RemoteControlDeps = {
  /** This device has a mouse and keyboard to control with. */
  canControl: boolean;
  /** Sends to the other side; false when the channel is not open. */
  send: (message: ControlMessage) => boolean;
  native: {
    start: () => Promise<NativeStart>;
    play: (token: string, events: RemoteInput[]) => Promise<boolean>;
    stop: (token: string) => Promise<void>;
  };
  onChange: (snapshot: RemoteControlSnapshot) => void;
  notice: (notice: ControlNotice) => void;
};

export const ASK_TIMEOUT_MS = 30_000;
export const HEARTBEAT_MS = 1_000;
const MAX_BATCH = 256;

const INITIAL: RemoteControlSnapshot = {
  peerCanControl: false,
  peerPlaysScreenAudio: false,
  sharer: "none",
  hotkey: "",
  viewer: "none",
  remoteControllable: null,
  blocked: false,
};

export class RemoteControlLink {
  private state = INITIAL;
  private readonly deps: RemoteControlDeps;
  /** What is shared from here: null nothing, false not controllable (a window), true a whole screen. */
  private share: boolean | null = null;
  // Both sides may share at once, so each role has its own grant: what was given here, what is held there.
  private grantId = "";
  private heldId = "";
  private token = "";
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private askingTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private waiting: RemoteInput[] = [];
  private playing = false;

  constructor(deps: RemoteControlDeps) {
    this.deps = deps;
  }

  get snapshot() {
    return this.state;
  }

  // ── Connection ──

  opened() {
    this.deps.send({ t: "hello", canControl: this.deps.canControl, screenAudio: true });
    if (this.share !== null) this.deps.send({ t: "share", controllable: this.share });
  }

  /** The connection dropped, maybe for a moment: control ends, what is known of the other side stays. */
  dropped() {
    this.endAsSharer("connection");
    this.endAsViewer("connection");
  }

  /** The call is over or starts afresh. */
  closed() {
    this.endAsSharer("share-ended");
    this.endAsViewer("share-ended");
    this.update({ ...INITIAL });
  }

  // ── Sharer ──

  setShare(controllable: boolean | null) {
    if (this.share === controllable) return;
    this.share = controllable;
    this.endAsSharer("share-ended");
    this.deps.send({ t: "share", controllable });
  }

  /** Agrees to the request that is on the screen now. */
  accept() {
    if (this.state.sharer === "asked") void this.grant(true);
  }

  /** Hands control over without being asked. */
  give() {
    if (this.state.peerCanControl && (this.state.sharer === "none" || this.state.sharer === "asked")) {
      void this.grant(this.state.sharer === "asked");
    }
  }

  decline() {
    if (this.state.sharer !== "asked") return;
    this.leaveSharer();
    this.deps.send({ t: "declined" });
  }

  takeBack() {
    this.endAsSharer("taken-back");
  }

  /** The Go side ended control: the shortcut, the banner, silence or a missing monitor. */
  nativeEnded(reason: string) {
    this.endAsSharer(
      reason === "hotkey" || reason === "banner" ? "taken-back" : reason === "silence" ? "connection" : "failed",
    );
  }

  nativeBlocked(on: boolean) {
    if (this.state.sharer === "granted") this.deps.send({ t: "blocked", on });
  }

  private async grant(asked: boolean) {
    if (!this.share) {
      this.deps.notice({ kind: "start-failed", error: "not-screen" });
      return;
    }
    clearTimeout(this.askTimer);
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.grantId = id;
    this.update({ sharer: "starting" });
    const started = await this.deps.native
      .start()
      .catch((err): NativeStart => ({ token: "", hotkey: "", error: String(err) }));
    if (this.grantId !== id) {
      // Taken back, or the share ended, while it was starting.
      if (started.token) void this.deps.native.stop(started.token);
      return;
    }
    if (!started.token) {
      this.leaveSharer();
      if (asked) this.deps.send({ t: "declined" });
      this.deps.notice({ kind: "start-failed", error: started.error });
      return;
    }
    this.token = started.token;
    this.update({ sharer: "granted", hotkey: started.hotkey });
    if (!this.deps.send({ t: "granted", id, asked })) this.endAsSharer("connection");
  }

  private endAsSharer(reason: EndReason) {
    const { sharer } = this.state;
    if (sharer === "none") return;
    const { grantId: id, token } = this;
    this.leaveSharer();
    if (token) void this.deps.native.stop(token);
    if (sharer === "granted") {
      this.deps.send({ t: "ended", id, reason });
      this.deps.notice({ kind: "ended", side: "sharer", reason });
    } else if (reason !== "released") {
      this.deps.send({ t: "declined" });
    }
  }

  private leaveSharer() {
    clearTimeout(this.askTimer);
    this.grantId = "";
    this.token = "";
    this.waiting = [];
    this.update({ sharer: "none", hotkey: "" });
  }

  /** Calls to Go may overtake each other, so the next batch leaves only after the previous one is played. */
  private async play(events: RemoteInput[]) {
    for (const event of events) queueInput(this.waiting, event);
    if (this.playing) return;
    this.playing = true;
    try {
      do {
        const token = this.token;
        const played = await this.deps.native.play(token, this.waiting.splice(0, MAX_BATCH)).catch(() => true);
        if (!played) {
          // Ended on the Go side. Its own message says why and is on its way; this is for when it is lost.
          this.waiting = [];
          setTimeout(() => token && token === this.token && this.endAsSharer("failed"), 500);
          return;
        }
      } while (this.token && this.waiting.length > 0);
    } finally {
      this.playing = false;
    }
  }

  // ── Viewer ──

  ask() {
    if (this.state.viewer !== "none" || !this.state.remoteControllable || !this.deps.canControl) return;
    if (!this.deps.send({ t: "ask" })) return;
    this.update({ viewer: "asking" });
    this.askingTimer = setTimeout(() => {
      this.cancelAsk();
      this.deps.notice({ kind: "ask-expired" });
    }, ASK_TIMEOUT_MS);
  }

  cancelAsk() {
    if (this.state.viewer !== "asking") return;
    this.leaveViewer();
    this.deps.send({ t: "cancel" });
  }

  /** The viewer gives control up. */
  release() {
    this.endAsViewer("released");
  }

  input(events: RemoteInput[]) {
    if (this.state.viewer === "controlling") this.deps.send({ t: "input", id: this.heldId, events });
  }

  private endAsViewer(reason: EndReason) {
    if (this.state.viewer === "none") return;
    if (this.state.viewer === "asking") {
      this.cancelAsk();
      return;
    }
    const id = this.heldId;
    this.leaveViewer();
    this.deps.send({ t: "ended", id, reason });
    this.deps.notice({ kind: "ended", side: "viewer", reason });
  }

  private leaveViewer() {
    clearTimeout(this.askingTimer);
    clearInterval(this.heartbeat);
    this.heldId = "";
    this.update({ viewer: "none", blocked: false });
  }

  // ── Messages of the other side ──

  receive(raw: unknown) {
    const message = raw as ControlMessage;
    const { sharer, viewer } = this.state;
    switch (message?.t) {
      case "hello":
        this.update({ peerCanControl: message.canControl === true, peerPlaysScreenAudio: message.screenAudio === true });
        break;
      case "share": {
        const controllable = typeof message.controllable === "boolean" ? message.controllable : null;
        this.endAsViewer("share-ended");
        this.update({ remoteControllable: controllable });
        break;
      }
      case "ask":
        if (sharer !== "none") break;
        if (!this.share) {
          this.deps.send({ t: "declined" });
          break;
        }
        this.update({ sharer: "asked" });
        this.askTimer = setTimeout(() => this.decline(), ASK_TIMEOUT_MS);
        this.deps.notice({ kind: "asked" });
        break;
      case "cancel":
        if (sharer === "asked" || sharer === "starting") {
          const { token } = this;
          this.leaveSharer();
          if (token) void this.deps.native.stop(token);
        }
        break;
      case "declined":
        if (viewer !== "asking") break;
        this.leaveViewer();
        this.deps.notice({ kind: "declined" });
        break;
      case "granted":
        if (typeof message.id !== "string") break;
        if (viewer === "controlling" || !this.deps.canControl || (message.asked && viewer !== "asking")) {
          // Asked for and called off meanwhile: do not take what is no longer wanted.
          this.deps.send({ t: "ended", id: message.id, reason: "released" });
          break;
        }
        clearTimeout(this.askingTimer);
        this.heldId = message.id;
        this.update({ viewer: "controlling", blocked: false });
        this.heartbeat = setInterval(() => this.input([]), HEARTBEAT_MS);
        this.deps.notice({ kind: "granted", asked: message.asked });
        break;
      case "ended":
        // Always about one grant: a late "ended" must not close the next one.
        if (!message.id) break;
        if (sharer === "granted" && message.id === this.grantId) {
          const { token } = this;
          this.leaveSharer();
          void this.deps.native.stop(token);
          this.deps.notice({ kind: "ended", side: "sharer", reason: message.reason });
        } else if (viewer === "controlling" && message.id === this.heldId) {
          this.leaveViewer();
          this.deps.notice({ kind: "ended", side: "viewer", reason: message.reason });
        }
        break;
      case "blocked":
        if (viewer === "controlling") this.update({ blocked: message.on === true });
        break;
      case "input":
        if (sharer !== "granted" || message.id !== this.grantId || !Array.isArray(message.events)) break;
        void this.play(message.events.slice(0, MAX_BATCH).map(cleanInput).filter((e) => e !== null));
        break;
    }
  }

  private update(change: Partial<RemoteControlSnapshot>) {
    this.state = { ...this.state, ...change };
    this.deps.onChange(this.state);
  }
}

const TYPES = ["move", "button", "wheel", "key", "release"];

/** Copies only what Go expects, in the types it expects. */
function cleanInput(raw: any): RemoteInput | null {
  if (!raw || !TYPES.includes(raw.t)) return null;
  const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const whole = (v: unknown) => Math.max(-1e6, Math.min(1e6, Math.trunc(number(v))));
  return {
    t: raw.t,
    x: number(raw.x),
    y: number(raw.y),
    b: whole(raw.b),
    d: raw.d === true,
    wx: whole(raw.wx),
    wy: whole(raw.wy),
    c: typeof raw.c === "string" ? raw.c.slice(0, 32) : "",
  };
}

/** Adds an action to a queue; of moves in a row only the last one matters, turns of the wheel add up. */
export function queueInput(queue: RemoteInput[], event: RemoteInput) {
  const last = queue[queue.length - 1];
  if (event.t === "move" && last?.t === "move") {
    queue[queue.length - 1] = event;
  } else if (event.t === "wheel" && last?.t === "wheel") {
    queue[queue.length - 1] = { ...event, wx: (last.wx ?? 0) + (event.wx ?? 0), wy: (last.wy ?? 0) + (event.wy ?? 0) };
  } else {
    queue.push(event);
  }
}

type Box = { left: number; top: number; width: number; height: number };

/**
 * Where on the shared picture a point of the page is, 0..1 on both axes. The picture is fitted into the
 * box as `object-fit: contain` does, so there may be black bars: `inside` is false on them, and the point
 * is then the nearest one of the picture.
 */
export function pointOnPicture(clientX: number, clientY: number, box: Box, pictureWidth: number, pictureHeight: number) {
  if (!(pictureWidth > 0 && pictureHeight > 0 && box.width > 0 && box.height > 0)) return null;
  const scale = Math.min(box.width / pictureWidth, box.height / pictureHeight);
  const width = pictureWidth * scale;
  const height = pictureHeight * scale;
  const x = (clientX - box.left - (box.width - width) / 2) / width;
  const y = (clientY - box.top - (box.height - height) / 2) / height;
  const within = (v: number) => Math.max(0, Math.min(1, v));
  return { x: within(x), y: within(y), inside: x >= 0 && x <= 1 && y >= 0 && y <= 1 };
}
