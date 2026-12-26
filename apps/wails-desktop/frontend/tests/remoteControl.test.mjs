import assert from "node:assert/strict";
import { afterEach, test, mock } from "node:test";
import { ASK_TIMEOUT_MS, RemoteControlLink, pointOnPicture, queueInput } from "../src/lib/remoteControl.ts";

const open = [];
afterEach(() => open.splice(0).forEach((side) => side.link.closed())); // stops the heartbeats

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Two sides of a call with a channel between them, as JSON, like the real one. */
function call({ viewerCanControl = true, share = true, start } = {}) {
  const wire = { open: true, log: [] };
  const make = (name, canControl, other) => {
    const side = { notices: [], started: 0, played: [], stopped: [] };
    side.link = new RemoteControlLink({
      canControl,
      send: (message) => {
        if (!wire.open) return false;
        wire.log.push([name, message.t]);
        other().link.receive(JSON.parse(JSON.stringify(message)));
        return true;
      },
      native: {
        start: async () => {
          side.started++;
          return start ? start() : { token: `token-${side.started}`, hotkey: "Ctrl+Alt+Q", error: "" };
        },
        play: async (token, events) => {
          side.played.push([token, events]);
          return !side.over;
        },
        stop: async (token) => void side.stopped.push(token),
      },
      onChange: () => {},
      notice: (n) => side.notices.push(n),
    });
    return side;
  };
  const sides = {};
  sides.sharer = make("sharer", true, () => sides.viewer);
  sides.viewer = make("viewer", viewerCanControl, () => sides.sharer);
  open.push(sides.sharer, sides.viewer);
  sides.sharer.link.opened();
  sides.viewer.link.opened();
  sides.sharer.link.setShare(share);
  return { ...sides, wire };
}

const key = { t: "key", c: "KeyA", d: true };
const played = (side) => side.played.flatMap(([, events]) => events);

test("ask, accept, control, give up", async () => {
  const { sharer, viewer } = call();
  viewer.link.ask();
  assert.equal(sharer.link.snapshot.sharer, "asked");
  assert.equal(sharer.started, 0, "asking alone starts nothing");
  sharer.link.accept();
  await settle();
  assert.equal(viewer.link.snapshot.viewer, "controlling");
  viewer.link.input([key]);
  await settle();
  assert.equal(played(sharer)[0].c, "KeyA");
  viewer.link.release();
  assert.equal(sharer.link.snapshot.sharer, "none");
  assert.deepEqual(sharer.stopped, ["token-1"]);
});

test("input without consent is never played", async () => {
  const { sharer, viewer } = call();
  const inject = (id) => sharer.link.receive({ t: "input", id, events: [key] });
  inject("");
  inject(undefined);
  viewer.link.input([key]);
  viewer.link.ask();
  inject("");
  sharer.link.accept();
  inject(""); // still starting
  await settle();
  inject("a-guess");
  assert.equal(sharer.played.length, 0);
  viewer.link.input([key]);
  await settle();
  assert.equal(sharer.played.length, 1);
  sharer.link.takeBack();
  viewer.link.input([key]);
  await settle();
  assert.equal(sharer.played.length, 1);
});

test("a viewer cannot grant control to itself", async () => {
  const { sharer } = call();
  sharer.link.receive({ t: "granted", id: "x", asked: false });
  sharer.link.receive({ t: "input", id: "x", events: [key] });
  await settle();
  assert.equal(sharer.started, 0);
  assert.equal(sharer.played.length, 0);
});

test("decline", () => {
  const { sharer, viewer } = call();
  viewer.link.ask();
  sharer.link.decline();
  assert.equal(viewer.link.snapshot.viewer, "none");
  assert.deepEqual(viewer.notices, [{ kind: "declined" }]);
  assert.equal(sharer.started, 0);
});

test("give without being asked", async () => {
  const { sharer, viewer } = call();
  sharer.link.give();
  await settle();
  assert.equal(viewer.link.snapshot.viewer, "controlling");
  assert.deepEqual(viewer.notices, [{ kind: "granted", asked: false }]);
});

test("a phone cannot ask and cannot be given control", async () => {
  const { sharer, viewer } = call({ viewerCanControl: false });
  viewer.link.ask();
  sharer.link.give();
  await settle();
  assert.equal(sharer.link.snapshot.sharer, "none");
  assert.equal(sharer.started, 0);
});

test("a shared window cannot be controlled", async () => {
  const { sharer, viewer } = call({ share: false });
  viewer.link.ask();
  assert.equal(viewer.link.snapshot.viewer, "none");
  sharer.link.receive({ t: "ask" }); // asked anyway
  assert.equal(sharer.link.snapshot.sharer, "none");
  sharer.link.give();
  await settle();
  assert.equal(sharer.started, 0);
  assert.deepEqual(sharer.notices, [{ kind: "start-failed", error: "not-screen" }]);
});

test("control ends on both sides with the share, the call, the shortcut and the connection", async () => {
  for (const [end, reason] of [
    [(c) => c.sharer.link.setShare(null), "share-ended"],
    [(c) => c.sharer.link.takeBack(), "taken-back"],
    [(c) => c.sharer.link.nativeEnded("hotkey"), "taken-back"],
    [(c) => c.sharer.link.nativeEnded("silence"), "connection"],
    [(c) => c.sharer.link.dropped(), "connection"],
    [(c) => c.sharer.link.closed(), "share-ended"],
    [(c) => c.viewer.link.closed(), "share-ended"],
  ]) {
    const c = call();
    c.sharer.link.give();
    await settle();
    end(c);
    assert.equal(c.sharer.link.snapshot.sharer, "none", reason);
    assert.equal(c.viewer.link.snapshot.viewer, "none", reason);
    assert.deepEqual(c.sharer.stopped, ["token-1"], reason);
    assert.equal(c.viewer.notices.at(-1).reason, reason);
  }
});

test("control ends on each side alone when the wire is cut", async () => {
  const { sharer, viewer, wire } = call();
  sharer.link.give();
  await settle();
  wire.open = false;
  sharer.link.dropped();
  viewer.link.dropped();
  assert.deepEqual(sharer.stopped, ["token-1"]);
  assert.equal(viewer.link.snapshot.viewer, "none");
  wire.open = true;
  viewer.link.ask(); // what is known of the other side is still there
  assert.equal(sharer.link.snapshot.sharer, "asked");
});

test("a new share needs new consent", async () => {
  const { sharer, viewer } = call();
  sharer.link.give();
  await settle();
  sharer.link.setShare(null);
  sharer.link.setShare(true);
  viewer.link.input([key]);
  await settle();
  assert.equal(sharer.played.length, 0);
});

test("late messages of an old grant do not touch the next one", async () => {
  const { sharer, viewer } = call();
  let oldId;
  sharer.link.give();
  await settle();
  oldId = viewer.link.heldId;
  sharer.link.takeBack();
  sharer.link.give();
  await settle();
  sharer.link.receive({ t: "input", id: oldId, events: [key] });
  sharer.link.receive({ t: "ended", id: oldId, reason: "released" });
  viewer.link.receive({ t: "ended", id: oldId, reason: "taken-back" });
  await settle();
  assert.equal(sharer.played.length, 0);
  assert.equal(sharer.link.snapshot.sharer, "granted");
  assert.equal(viewer.link.snapshot.viewer, "controlling");
});

test("taken back or called off while it was starting", async () => {
  for (const act of ["takeBack", "cancel"]) {
    let go;
    const { sharer, viewer } = call({ start: () => new Promise((r) => (go = r)) });
    viewer.link.ask();
    sharer.link.accept();
    await settle();
    act === "cancel" ? viewer.link.cancelAsk() : sharer.link.takeBack();
    go({ token: "late", hotkey: "", error: "" });
    await settle();
    assert.deepEqual(sharer.stopped, ["late"], act);
    assert.equal(sharer.link.snapshot.sharer, "none", act);
    assert.equal(viewer.link.snapshot.viewer, "none", act);
  }
});

test("the viewer is told when the sharer's computer cannot start it", async () => {
  const { sharer, viewer } = call({ start: async () => ({ token: "", hotkey: "", error: "no-hotkey" }) });
  viewer.link.ask();
  sharer.link.accept();
  await settle();
  assert.deepEqual(sharer.notices.at(-1), { kind: "start-failed", error: "no-hotkey" });
  assert.equal(viewer.link.snapshot.viewer, "none");
});

test("a request nobody answers expires", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { sharer, viewer } = call();
    viewer.link.ask();
    mock.timers.tick(ASK_TIMEOUT_MS + 1);
    assert.equal(sharer.link.snapshot.sharer, "none");
    assert.equal(viewer.link.snapshot.viewer, "none");
    sharer.link.accept();
    assert.equal(sharer.started, 0, "an expired request cannot be accepted");
  } finally {
    mock.timers.reset();
  }
});

test("batches are played one after another, in order", async () => {
  const { sharer, viewer } = call();
  sharer.link.give();
  await settle();
  for (const c of ["KeyA", "KeyB", "KeyC"]) viewer.link.input([{ t: "key", c, d: true }]);
  await settle();
  assert.deepEqual(played(sharer).map((e) => e.c), ["KeyA", "KeyB", "KeyC"]);
  assert.equal(sharer.played.length, 2, "what came during the first call went together");
});

test("both share and control each other at once", async () => {
  const { sharer: a, viewer: b } = call();
  b.link.setShare(true);
  a.link.give();
  b.link.give();
  await settle();
  a.link.input([key]);
  b.link.input([key]);
  await settle();
  assert.equal(a.played.length, 1);
  assert.equal(b.played.length, 1);
  a.link.takeBack();
  assert.equal(b.link.snapshot.viewer, "none");
  assert.equal(b.link.snapshot.sharer, "granted", "the other direction goes on");
  assert.equal(a.link.snapshot.viewer, "controlling");
});

test("the reason of the shortcut is told even when input was refused first", async () => {
  const { sharer, viewer } = call();
  sharer.link.give();
  await settle();
  sharer.over = true;
  viewer.link.input([key]);
  await settle();
  assert.equal(viewer.link.snapshot.viewer, "controlling");
  sharer.link.nativeEnded("hotkey");
  assert.equal(viewer.notices.at(-1).reason, "taken-back");
  sharer.link.give();
  await settle();
  viewer.link.input([key]);
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(viewer.notices.at(-1).reason, "failed", "nobody said why");
});

test("junk from the wire", async () => {
  const { sharer } = call();
  for (const junk of [null, 5, "x", {}, { t: "input" }, { t: "ended" }, { t: "granted" }]) sharer.link.receive(junk);
  sharer.link.give();
  await settle();
  sharer.link.receive({ t: "input", id: sharer.link.grantId, events: [null, { t: "boom" }, { t: "button", b: 1.7, x: "1", d: 1 }] });
  await settle();
  assert.deepEqual(played(sharer), [{ t: "button", x: 0, y: 0, b: 1, d: false, wx: 0, wy: 0, c: "" }]);
  sharer.link.takeBack();
});

test("moves in a row collapse, clicks between them stay", () => {
  const queue = [];
  const events = [
    { t: "move", x: 0.1 }, { t: "move", x: 0.2 }, { t: "button", b: 0, d: true }, { t: "move", x: 0.3 }, { t: "move", x: 0.4 },
    { t: "wheel", wy: 120, wx: 0 }, { t: "wheel", wy: 120, wx: 0 },
  ];
  for (const e of events) queueInput(queue, e);
  assert.deepEqual(queue.map((e) => e.x ?? e.wy ?? e.t), [0.2, "button", 0.4, 240]);
});

test("a point on a picture with black bars", () => {
  const box = { left: 100, top: 50, width: 1000, height: 1000 };
  const at = (x, y, w = 1920, h = 1080) => {
    const p = pointOnPicture(x, y, box, w, h);
    return p && { ...p, x: Number(p.x.toFixed(9)), y: Number(p.y.toFixed(9)) };
  };
  // 1920x1080 in 1000x1000: the picture is 1000x562.5, bars of 218.75 above and below.
  assert.deepEqual(at(600, 550), { x: 0.5, y: 0.5, inside: true });
  assert.deepEqual(at(100, 50 + 218.75), { x: 0, y: 0, inside: true });
  assert.deepEqual(at(1100, 50 + 218.75 + 562.5), { x: 1, y: 1, inside: true });
  assert.deepEqual(at(600, 60), { x: 0.5, y: 0, inside: false });
  // A tall monitor has its bars left and right.
  assert.equal(at(110, 550, 1080, 1920).inside, false);
  assert.deepEqual(at(600, 550, 1080, 1920), { x: 0.5, y: 0.5, inside: true });
  assert.equal(at(0, 0, 0, 0), null);
});
