import assert from "node:assert/strict";
import { test } from "node:test";

import {
    cleanTrackTitle,
    formatClock,
    formatProgress,
    formatTemplate,
    MAX_STATUS_LENGTH,
    normalizeStatusText,
    pickChunk,
    pickStatusPhase,
    splitIntoChunks,
} from "../plugin/text.ts";

test("formatTemplate replaces every placeholder", () => {
    const out = formatTemplate("{lyrics} — {title} / {artist} ({album})", {
        lyrics: "hello",
        title: "Song",
        artist: "Artist",
        album: "Album",
    });
    assert.equal(out, "hello — Song / Artist (Album)");
});

test("formatTemplate turns missing variables into empty strings", () => {
    assert.equal(formatTemplate("{lyrics} - {artist}", { lyrics: "x" }), "x - ");
    assert.equal(formatTemplate("", { lyrics: "x" }), "");
});

test("formatTemplate supports the {original} placeholder", () => {
    assert.equal(
        formatTemplate("{original} → {lyrics}", { original: "hello", lyrics: "merhaba" }),
        "hello → merhaba"
    );
});

test("normalizeStatusText collapses whitespace and trims", () => {
    assert.equal(normalizeStatusText("  hello   world \n next line  "), "hello world next line");
    assert.equal(normalizeStatusText("\t\n"), "");
    assert.equal(normalizeStatusText(""), "");
});

test("normalizeStatusText keeps short text untouched", () => {
    assert.equal(normalizeStatusText("Never gonna give you up"), "Never gonna give you up");
});

test("normalizeStatusText pads one-character text with an invisible character", () => {
    const out = normalizeStatusText("♪");
    assert.equal(out.length, 2);
    assert.equal(out[0], "♪");
    assert.equal(out[1], "\u200B");
});

test("normalizeStatusText truncates to 128 UTF-16 units with an ellipsis", () => {
    const long = "a".repeat(200);
    const out = normalizeStatusText(long);
    assert.equal(out.length, MAX_STATUS_LENGTH);
    assert.equal(out.endsWith("…"), true);
    assert.equal(out.slice(0, -1), "a".repeat(127));
});

test("normalizeStatusText leaves a 128-character line alone", () => {
    const exact = "b".repeat(128);
    assert.equal(normalizeStatusText(exact), exact);
});

test("normalizeStatusText never splits a surrogate pair", () => {
    // 127 ASCII chars + one emoji (2 UTF-16 units) = 129 units -> must not leave a lone high surrogate
    const input = "c".repeat(127) + "🎵";
    const out = normalizeStatusText(input);
    assert.equal(out.length <= MAX_STATUS_LENGTH, true);
    assert.equal(out.endsWith("…"), true);
    assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(out), false);
});

test("splitIntoChunks keeps short text as a single chunk", () => {
    assert.deepEqual(splitIntoChunks("  hello   world ", 128), ["hello world"]);
    assert.deepEqual(splitIntoChunks("", 128), []);
});

test("splitIntoChunks breaks on spaces and loses nothing", () => {
    const text = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu";
    const chunks = splitIntoChunks(text, 20);

    assert.equal(chunks.length > 1, true);
    for (const chunk of chunks) assert.equal(chunk.length <= 20, true);
    assert.equal(chunks.join(" "), text);
});

test("splitIntoChunks hard-cuts text without spaces and keeps every character", () => {
    const text = "a".repeat(50);
    const chunks = splitIntoChunks(text, 20);

    assert.deepEqual(chunks.map(c => c.length), [20, 20, 10]);
    assert.equal(chunks.join(""), text);
});

test("splitIntoChunks never splits a surrogate pair", () => {
    const text = "d".repeat(19) + "🎵" + "e".repeat(10);
    const chunks = splitIntoChunks(text, 20);

    for (const chunk of chunks) {
        assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(chunk), false);
        assert.equal(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(chunk), false);
    }
    assert.equal(chunks.join(""), text);
});

test("pickChunk rotates through the chunks across the line duration", () => {
    const chunks = ["one", "two", "three"];
    assert.equal(pickChunk(chunks, 0, 9000), "one");
    assert.equal(pickChunk(chunks, 2999, 9000), "one");
    assert.equal(pickChunk(chunks, 3000, 9000), "two");
    assert.equal(pickChunk(chunks, 6000, 9000), "three");
    assert.equal(pickChunk(chunks, 999999, 9000), "three");
    assert.equal(pickChunk(chunks, -500, 9000), "one");
    assert.equal(pickChunk(["only"], 5000, 9000), "only");
    assert.equal(pickChunk([], 5000, 9000), "");
});

test("cleanTrackTitle strips release noise from Spotify titles", () => {
    assert.equal(cleanTrackTitle("Get Lucky (feat. Pharrell Williams & Nile Rodgers)"), "Get Lucky");
    assert.equal(cleanTrackTitle("Blinding Lights - Remastered 2011"), "Blinding Lights");
    assert.equal(cleanTrackTitle("Song [Radio Edit]"), "Song");
    assert.equal(cleanTrackTitle("Song (Live at Wembley)"), "Song");
    assert.equal(cleanTrackTitle("Song - 2011 Remaster"), "Song");
    assert.equal(cleanTrackTitle("Song (Sped Up)"), "Song");
});

test("cleanTrackTitle leaves plain titles alone", () => {
    assert.equal(cleanTrackTitle("Her Şeyi Yak"), "Her Şeyi Yak");
    assert.equal(cleanTrackTitle("Never Gonna Give You Up"), "Never Gonna Give You Up");
    assert.equal(cleanTrackTitle("A - B"), "A - B");
    assert.equal(cleanTrackTitle(""), "");
});

test("formatProgress renders an 8-block bar from the playback position", () => {
    assert.equal(formatProgress(0, 200_000), "▱▱▱▱▱▱▱▱");
    assert.equal(formatProgress(25_000, 200_000), "▰▱▱▱▱▱▱▱");
    assert.equal(formatProgress(100_000, 200_000), "▰▰▰▰▱▱▱▱");
    assert.equal(formatProgress(200_000, 200_000), "▰▰▰▰▰▰▰▰");
    assert.equal(formatProgress(999_999, 200_000), "▰▰▰▰▰▰▰▰");
    assert.equal(formatProgress(-5_000, 200_000), "▱▱▱▱▱▱▱▱");
});

test("formatProgress handles unknown durations and custom block counts", () => {
    assert.equal(formatProgress(10_000, 0), "");
    assert.equal(formatProgress(Number.NaN, 100_000), "");
    assert.equal(formatProgress(10_000, 100_000, 4), "▱▱▱▱");
    assert.equal(formatProgress(50_000, 100_000, 4), "▰▰▱▱");
    assert.equal(formatProgress(100_000, 100_000, 1), "▰");
    assert.equal(formatProgress(10_000, 100_000, 1), "▱");
});

test("formatTemplate supports the {progress} and {next} placeholders", () => {
    assert.equal(
        formatTemplate("{progress} {lyrics} › {next}", {
            progress: "▰▰▰▱▱▱▱▱",
            lyrics: "current line",
            next: "upcoming line",
        }),
        "▰▰▰▱▱▱▱▱ current line › upcoming line"
    );
});

test("formatTemplate supports the {elapsed} and {remaining} placeholders", () => {
    assert.equal(
        formatTemplate("{elapsed} / {remaining} · {lyrics}", {
            elapsed: "1:23",
            remaining: "-2:10",
            lyrics: "line",
        }),
        "1:23 / -2:10 · line"
    );
});

test("formatClock renders m:ss", () => {
    assert.equal(formatClock(0), "0:00");
    assert.equal(formatClock(9_400), "0:09");
    assert.equal(formatClock(61_000), "1:01");
    assert.equal(formatClock(359_999), "5:59");
    assert.equal(formatClock(-1), "0:00");
    assert.equal(formatClock(Number.NaN), "0:00");
});

test("formatTemplate supports the {prev} placeholder", () => {
    assert.equal(
        formatTemplate("{prev} → {lyrics}", { prev: "previous line", lyrics: "current line" }),
        "previous line → current line"
    );
    assert.equal(formatTemplate("[{prev}] {lyrics}", { lyrics: "current line" }), "[] current line");
});

test("pickStatusPhase: lyrics wins while a synced line is active", () => {
    assert.equal(pickStatusPhase(true, true, 45_000, 10), "lyrics");
    // The intro window does not matter once a line is active.
    assert.equal(pickStatusPhase(true, true, 5_000, 10), "lyrics");
});

test("pickStatusPhase: intro while lyrics exist but the first line has not started", () => {
    assert.equal(pickStatusPhase(true, false, 0, 10), "intro");
    assert.equal(pickStatusPhase(true, false, 9_999, 10), "intro");
});

test("pickStatusPhase: fallback after the intro window, without lyrics or with intro off", () => {
    assert.equal(pickStatusPhase(true, false, 10_000, 10), "fallback");
    assert.equal(pickStatusPhase(true, false, 60_000, 10), "fallback");
    assert.equal(pickStatusPhase(true, false, 2_000, 0), "fallback");
    assert.equal(pickStatusPhase(false, false, 2_000, 10), "fallback");
    assert.equal(pickStatusPhase(false, true, 2_000, 10), "fallback");
    assert.equal(pickStatusPhase(true, false, Number.NaN, 10), "fallback");
});
