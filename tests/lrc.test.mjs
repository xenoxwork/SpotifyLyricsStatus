import assert from "node:assert/strict";
import { test } from "node:test";

import { getLineAt, parseLrc, parseTimedLines } from "../plugin/lrc.ts";

test("parses centisecond and millisecond timestamps", () => {
    const lines = parseLrc([
        "[00:19.32] We're no strangers to love",
        "[00:23.21] You know the rules and so do I",
        "[01:02.345] millisecond precision",
        "[02:00] whole seconds",
    ].join("\n"));

    assert.deepEqual(lines, [
        { timeMs: 19320, text: "We're no strangers to love" },
        { timeMs: 23210, text: "You know the rules and so do I" },
        { timeMs: 62345, text: "millisecond precision" },
        { timeMs: 120000, text: "whole seconds" },
    ]);
});

test("expands a line with several timestamps and sorts the result", () => {
    const lines = parseLrc([
        "[01:00.00][00:10.00] chorus line",
        "[00:30.00] verse",
    ].join("\n"));

    assert.deepEqual(lines, [
        { timeMs: 10000, text: "chorus line" },
        { timeMs: 30000, text: "verse" },
        { timeMs: 60000, text: "chorus line" },
    ]);
});

test("ignores metadata tags, word timestamps and empty lines", () => {
    const lines = parseLrc([
        "[ar:Some Artist]",
        "[ti:Some Title]",
        "[length:03:30]",
        "[00:01.00] <00:01.00> Hello <00:01.50> world",
        "[00:02.00]   ",
        "",
        "not a lyric line at all",
        "[00:03.00] real line",
    ].join("\n"));

    assert.deepEqual(lines, [
        { timeMs: 1000, text: "Hello world" },
        { timeMs: 3000, text: "real line" },
    ]);
});

test("applies the LRC offset tag (positive = earlier)", () => {
    const lines = parseLrc([
        "[offset:+500]",
        "[00:10.00] shifted",
    ].join("\n"));

    assert.deepEqual(lines, [{ timeMs: 9500, text: "shifted" }]);

    const negative = parseLrc([
        "[offset:-250]",
        "[00:10.00] delayed",
    ].join("\n"));

    assert.deepEqual(negative, [{ timeMs: 10250, text: "delayed" }]);
});

test("handles CRLF input and trailing whitespace", () => {
    const lines = parseLrc("[00:05.50] first\r\n[00:07.00] second   \r\n");
    assert.deepEqual(lines, [
        { timeMs: 5500, text: "first" },
        { timeMs: 7000, text: "second" },
    ]);
});

test("returns an empty list for garbage input", () => {
    assert.deepEqual(parseLrc(""), []);
    assert.deepEqual(parseLrc("just some text"), []);
    assert.deepEqual(parseLrc(undefined), []);
});

test("getLineAt picks the last line whose timestamp has passed", () => {
    const lines = parseLrc([
        "[00:10.00] one",
        "[00:20.00] two",
        "[00:30.00] three",
    ].join("\n"));

    assert.equal(getLineAt(lines, 0), null);
    assert.equal(getLineAt(lines, 9999), null);
    assert.equal(getLineAt(lines, 10000)?.text, "one");
    assert.equal(getLineAt(lines, 19999)?.text, "one");
    assert.equal(getLineAt(lines, 20000)?.text, "two");
    assert.equal(getLineAt(lines, 25000)?.text, "two");
    assert.equal(getLineAt(lines, 30000)?.text, "three");
    assert.equal(getLineAt(lines, 999999)?.text, "three");
});

test("getLineAt keeps the last sung line across instrumental gaps", () => {
    const lines = parseLrc([
        "[00:10.00] sung line",
        "[00:20.00] ",
        "[00:30.00] next line",
    ].join("\n"));

    assert.deepEqual(lines.map(l => l.text), ["sung line", "next line"]);
    assert.equal(getLineAt(lines, 25000)?.text, "sung line");
    assert.equal(getLineAt(lines, 30000)?.text, "next line");
});

test("getLineAt tolerates empty lists and non-finite positions", () => {
    assert.equal(getLineAt([], 1000), null);
    assert.equal(getLineAt(parseLrc("[00:01.00] a"), Number.NaN), null);
    assert.equal(getLineAt(parseLrc("[00:01.00] a"), Number.POSITIVE_INFINITY), null);
});

test("parseTimedLines maps Lyrica lines, drops blanks and sorts by time", () => {
    const lines = parseTimedLines([
        { text: "second", start_time: 5000, end_time: 8000 },
        { text: "   ", start_time: 1000 },
        { text: "\r", start_time: 1500 },
        { text: " first  line ", start_time: 2000, end_time: 3000 },
        { text: "bad time", start_time: "nope" },
        null,
    ]);

    assert.deepEqual(lines, [
        { timeMs: 2000, text: "first line" },
        { timeMs: 5000, text: "second" },
    ]);
});

test("parseTimedLines tolerates missing input", () => {
    assert.deepEqual(parseTimedLines(null), []);
    assert.deepEqual(parseTimedLines(undefined), []);
    assert.deepEqual(parseTimedLines([]), []);
});
