import assert from "node:assert/strict";
import { test } from "node:test";

import { decidePause } from "../plugin/pause.ts";

test("decidePause restores immediately when the grace is zero", () => {
    const out = decidePause(0, 1_000, 0);
    assert.equal(out.decision, "restore");
    assert.equal(out.since, 1_000);
});

test("decidePause waits inside the grace window and remembers when the pause started", () => {
    const first = decidePause(0, 10_000, 3_000);
    assert.equal(first.decision, "wait");
    assert.equal(first.since, 10_000);

    const later = decidePause(first.since, 12_999, 3_000);
    assert.equal(later.decision, "wait");
    assert.equal(later.since, 10_000);
});

test("decidePause restores once the grace window has passed", () => {
    const out = decidePause(10_000, 13_000, 3_000);
    assert.equal(out.decision, "restore");
    assert.equal(out.since, 10_000);
});

test("decidePause treats negative or invalid grace as no grace", () => {
    assert.equal(decidePause(0, 5_000, -100).decision, "restore");
    assert.equal(decidePause(0, 5_000, Number.NaN).decision, "restore");
    assert.equal(decidePause(0, 5_000, Number.POSITIVE_INFINITY).decision, "restore");
});
