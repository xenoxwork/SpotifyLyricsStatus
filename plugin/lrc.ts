/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Pure LRC (synced lyrics) parser + time lookup.
 * No Vencord/Discord imports on purpose: this file is unit-tested directly with Node.
 */

export interface LyricLine {
    /** Start time of the line in milliseconds from the beginning of the track. */
    timeMs: number;
    text: string;
}

const OFFSET_TAG = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
/** Enhanced-LRC word timestamps such as <00:12.34> that some providers embed in the line text. */
const WORD_TAG = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;

function fractionToMs(fraction: string | undefined): number {
    if (!fraction) return 0;
    if (fraction.length === 1) return Number(fraction) * 100;
    if (fraction.length === 2) return Number(fraction) * 10;
    return Number(fraction.slice(0, 3));
}

/**
 * Parses an LRC document into a time-sorted list of lyric lines.
 * Metadata tags ([ar:], [ti:], …), word-level timestamps and empty lines are dropped, so during an
 * instrumental gap `getLineAt` naturally keeps returning the last sung line.
 */
export function parseLrc(lrc: string): LyricLine[] {
    if (typeof lrc !== "string" || !lrc) return [];

    const lines: LyricLine[] = [];
    let offsetMs = 0;

    for (const rawLine of lrc.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;

        const offsetMatch = OFFSET_TAG.exec(line);
        if (offsetMatch) {
            offsetMs = Number(offsetMatch[1]) || 0;
            continue;
        }

        const timeTag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
        const times: number[] = [];
        let match: RegExpExecArray | null;
        while ((match = timeTag.exec(line)) !== null) {
            times.push(Number(match[1]) * 60_000 + Number(match[2]) * 1_000 + fractionToMs(match[3]));
        }
        if (times.length === 0) continue;

        const text = line.replace(timeTag, "").replace(WORD_TAG, "").replace(/\s+/g, " ").trim();
        if (!text) continue;

        for (const timeMs of times) lines.push({ timeMs, text });
    }

    // LRC offset is in milliseconds; a positive value makes the lyrics appear sooner.
    if (offsetMs !== 0) {
        for (const line of lines) line.timeMs = Math.max(0, line.timeMs - offsetMs);
    }

    lines.sort((a, b) => a.timeMs - b.timeMs);
    return lines;
}

export interface TimedLineInput {
    text?: string | null;
    start_time?: number | null;
}

/** Maps Lyrica-style timed lines ({ text, start_time } in ms) to sorted lyric lines, dropping empty entries. */
export function parseTimedLines(input: TimedLineInput[] | null | undefined): LyricLine[] {
    if (!Array.isArray(input)) return [];

    const lines: LyricLine[] = [];
    for (const item of input) {
        const text = (item?.text ?? "").replace(/\s+/g, " ").trim();
        const timeMs = Number(item?.start_time);
        if (!text || !Number.isFinite(timeMs)) continue;
        lines.push({ timeMs, text });
    }

    lines.sort((a, b) => a.timeMs - b.timeMs);
    return lines;
}

/** Returns the line active at `positionMs` (the last line whose timestamp has passed), or null before the first line. */
export function getLineAt(lines: LyricLine[], positionMs: number): LyricLine | null {
    if (!lines.length || !Number.isFinite(positionMs)) return null;

    let lo = 0;
    let hi = lines.length - 1;
    let found = -1;

    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (lines[mid].timeMs <= positionMs) {
            found = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    return found === -1 ? null : lines[found];
}
