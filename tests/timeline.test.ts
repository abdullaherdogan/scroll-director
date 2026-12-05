import assert from "node:assert/strict";
import test from "node:test";
import { createTimeline, evaluateTimeline, layerProgress, sample } from "../src/core/timeline.js";

test("scroll budgets distinguish dwell from incoming transitions", () => {
  const timeline = createTimeline([
    { id: "intro", duration: 2000 },
    { id: "journey", duration: 1500, transition: { type: "dissolve", duration: 500 } },
  ]);
  assert.equal(timeline.duration, 4000);
  assert.deepEqual(timeline.scenes.map(s => [s.transitionStart, s.start, s.end]), [[0, 0, 2000], [2000, 2500, 4000]]);
  const start = evaluateTimeline(timeline, .5);
  assert.equal(start.sceneId, "intro");
  assert.equal(start.transitionProgress, 0);
  assert.equal(start.scenes[0]!.progress, 1);
  assert.equal(start.scenes[1]!.progress, 0);
  const middle = evaluateTimeline(timeline, 2250 / 4000);
  assert.equal(middle.sceneId, "journey");
  assert.equal(middle.scenes[0]!.opacity, .5);
  assert.equal(middle.scenes[1]!.opacity, .5);
  assert.equal(evaluateTimeline(timeline, 1).sceneProgress, 1);
});

test("forward, reverse and direct jumps have identical frames at every sampled position", () => {
  const timeline = createTimeline([
    { id: "a", duration: 600 },
    { id: "b", duration: 1200, transition: "mask" },
    { id: "c", duration: 900, transition: "blur" },
  ]);
  const points = Array.from({ length: 101 }, (_, i) => i / 100);
  const expected = points.map(p => evaluateTimeline(timeline, p));
  for (const p of [...points].reverse()) assert.deepEqual(evaluateTimeline(timeline, p), expected[Math.round(p * 100)]);
  for (const i of [99, 0, 45, 100, 11, 80]) assert.deepEqual(evaluateTimeline(timeline, i / 100), expected[i]);
  assert.equal(evaluateTimeline(timeline, -100).progress, 0);
  assert.equal(evaluateTimeline(timeline, 100).progress, 1);
});

test("every transition has deterministic endpoints and no scene is lost", () => {
  for (const type of ["fade", "dissolve", "zoom", "mask", "blur", "cut"] as const) {
    const timeline = createTimeline([{ id: "a", duration: 1000 }, { id: "b", duration: 1000, transition: { type, duration: 400 } }]);
    const b = timeline.scenes[1]!;
    const end = evaluateTimeline(timeline, b.start / timeline.duration);
    assert.equal(end.sceneId, "b");
    assert.equal(end.scenes[0]!.visible, false);
    assert.deepEqual([end.scenes[1]!.opacity, end.scenes[1]!.scale, end.scenes[1]!.blur, end.scenes[1]!.clip], [1, 1, 0, 0]);
    if (type !== "cut") assert.equal(evaluateTimeline(timeline, (b.start - 200) / timeline.duration).transitionProgress, .5);
    else assert.equal(timeline.duration, 2000);
  }
});

test("keyframes support uneven offsets, segment easing and local windows", () => {
  assert.equal(sample([0, 100, 0], .5), 100);
  assert.equal(sample({ values: [0, 100, 200], offsets: [0, .2, 1] }, .1), 50);
  assert.equal(sample({ values: [0, 100], easing: "ease-in" }, .5), 12.5);
  assert.equal(sample([42], .2), 42);
  assert.equal(sample(undefined, .5, 1), 1);
  assert.equal(layerProgress({ id: "title", start: .2, end: .6 }, .1), 0);
  assert.ok(Math.abs(layerProgress({ id: "title", start: .2, end: .6 }, .4) - .5) < 1e-10);
  assert.equal(layerProgress({ id: "title", start: .2, end: .6 }, .9), 1);
});

test("invalid definitions fail before they reach the renderer", () => {
  assert.throws(() => createTimeline([]));
  assert.throws(() => createTimeline([{ id: "a", duration: 0 }]));
  assert.throws(() => createTimeline([{ id: "a", duration: Infinity }]));
  assert.throws(() => createTimeline([{ id: "a", duration: 1 }, { id: "a", duration: 1 }]));
  for (const animate of [{ x: [] }, { y: [0, NaN] }, { opacity: { values: [0, 1], offsets: [0, .5] } }]) {
    assert.throws(() => createTimeline([{ id: "a", duration: 1, layers: [{ id: "x", animate }] }]));
  }
  assert.throws(() => createTimeline([{ id: "a", duration: 1, layers: [{ id: "x", start: .8, end: .2 }] }]));
  assert.throws(() => evaluateTimeline(createTimeline([{ id: "a", duration: 1 }]), NaN));
});

test("compiled definitions are isolated from caller mutations and remain JSON serializable", () => {
  const values = [0, 200];
  const definition = { id: "a", duration: 1000, camera: { x: values }, layers: [{ id: "title", animate: { y: values } }] };
  const timeline = createTimeline([definition]);
  definition.duration = 1; values[1] = 999;
  assert.equal(timeline.duration, 1000);
  assert.equal(sample(timeline.scenes[0]!.camera!.x, 1), 200);
  assert.equal(sample(timeline.scenes[0]!.layers![0]!.animate!.y, 1), 200);
  assert.deepEqual(JSON.parse(JSON.stringify(evaluateTimeline(timeline, .5))), evaluateTimeline(timeline, .5));
});
