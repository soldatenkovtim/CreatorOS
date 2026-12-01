import { test } from "node:test";
import assert from "node:assert/strict";
import { wheelGeometry, angleAt } from "../components/live/rouletteMath";
import type { LiveEntry, LiveResult } from "../lib/live/types";

test("a sampled roulette lands on the server winner even with duplicate names or thousands of entries", () => {
  const entries: LiveEntry[] = Array.from({ length: 4000 }, (_, i) => ({
    id: String(i),
    name: "Viewer",
    status: "admitted",
    created: "",
    reason: "",
  }));
  const winner: LiveResult = {
    id: "round",
    entryId: "3999",
    name: "Viewer",
    slot: 1,
    created: "",
    revealAt: "",
    expires: null,
    status: "pending",
  };
  const wheel = wheelGeometry(entries, winner);
  assert.equal(wheel.items.length, 12);
  const selected = wheel.items.findIndex((e) => e.id === winner.entryId);
  const selectedCenter = ((selected + 0.5) * 360) / wheel.slots;
  assert.equal((wheel.target + selectedCenter) % 360, 0);
  assert.deepEqual(wheelGeometry(entries, winner), wheel);
});
test("spin progress is derived from server time after reload and respects reduced motion", () => {
  assert.equal(angleAt(1470, 100, 200, 40), 0);
  const mid = angleAt(1470, 100, 200, 150);
  assert.ok(mid > 735 && mid < 1470);
  assert.equal(angleAt(1470, 100, 200, 200), 1470);
  assert.equal(angleAt(1470, 100, 200, 3000), 1470);
  assert.equal(angleAt(1470, 100, 200, 150, true), 0);
  assert.equal(angleAt(1470, 100, 200, 200, true), 1470);
});
