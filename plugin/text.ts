/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Status text formatting/validation. Pure, no Vencord imports (unit-tested with Node).
 */

/** Discord's hard limit for custom status text (UTF-16 units). */
export const MAX_STATUS_LENGTH = 128;
/** Discord rejects custom statuses shorter than two characters. */
export const MIN_STATUS_LENGTH = 2;

const ZERO_WIDTH_SPACE = "\u200B";

export interface StatusTemplateVars {
    lyrics?: string;
    original?: string;
    progress?: string;
    prev?: string;
    next?: string;
    elapsed?: string;
    remaining?: string;
    title?: string;
    artist?: string;
    album?: string;
}

/** Replaces every supported placeholder in a status template. */
export function formatTemplate(template: string, vars: StatusTemplateVars): string {
    if (!template) return "";

    return template
        .replaceAll("{lyrics}", vars.lyrics ?? "")
        .replaceAll("{original}", vars.original ?? "")
        .replaceAll("{progress}", vars.progress ?? "")
        .replaceAll("{prev}", vars.prev ?? "")
        .replaceAll("{next}", vars.next ?? "")
        .replaceAll("{elapsed}", vars.elapsed ?? "")
        .replaceAll("{remaining}", vars.remaining ?? "")
        .replaceAll("{title}", vars.title ?? "")
        .replaceAll("{artist}", vars.artist ?? "")
        .replaceAll("{album}", vars.album ?? "");
}

export type StatusPhase = "lyrics" | "intro" | "fallback";

/**
 * Which template a track should be showing at `positionMs`:
 * - "lyrics":   a synced line is active,
 * - "intro":    synced lyrics exist, the first line has not started yet and the track is still inside
 *               the intro window (`introSeconds`),
 * - "fallback": no synced line (no lyrics at all, or the intro window is over) → fallbackFormat / nothing.
 */
export function pickStatusPhase(hasSyncedLyrics: boolean, lineActive: boolean, positionMs: number, introSeconds: number): StatusPhase {
    if (hasSyncedLyrics && lineActive) return "lyrics";
    if (hasSyncedLyrics && Number.isFinite(positionMs) && introSeconds > 0 && positionMs < introSeconds * 1000) return "intro";
    return "fallback";
}

/** Compact song progress bar, e.g. ▰▰▰▱▱▱▱▱ (8 blocks by default). Empty string when duration is unknown. */
export function formatProgress(positionMs: number, durationMs: number, blocks = 8): string {
    if (!Number.isFinite(positionMs) || !Number.isFinite(durationMs) || durationMs <= 0 || blocks < 1) return "";

    const ratio = Math.min(Math.max(positionMs / durationMs, 0), 1);
    const filled = Math.min(blocks, Math.floor(ratio * blocks));
    return "▰".repeat(filled) + "▱".repeat(blocks - filled);
}

/** m:ss clock for template variables like {elapsed} / {remaining}. */
export function formatClock(ms: number): string {
    if (!Number.isFinite(ms) || ms < 0) return "0:00";
    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Turns arbitrary template output into a value Discord accepts as a custom status:
 * single line, trimmed, at most 128 UTF-16 units, at least 2 characters.
 * Empty/whitespace-only input returns "" (meaning "nothing to show").
 */
export function normalizeStatusText(input: string, maxLength = MAX_STATUS_LENGTH): string {
    const collapsed = (input ?? "").replace(/\s+/g, " ").trim();
    if (!collapsed) return "";

    let text = collapsed;
    if (text.length > maxLength) {
        text = text.slice(0, maxLength - 1);
        // Never cut a surrogate pair in half (emoji would turn into a replacement character).
        const lastCode = text.charCodeAt(text.length - 1);
        if (lastCode >= 0xd800 && lastCode <= 0xdbff) text = text.slice(0, -1);
        text += "…";
    }

    if (text.length < MIN_STATUS_LENGTH) {
        text += ZERO_WIDTH_SPACE.repeat(MIN_STATUS_LENGTH - text.length);
    }

    return text;
}

/**
 * Splits a long lyric line into readable chunks of at most `maxLength` UTF-16 units,
 * preferring spaces as break points. Short text comes back as a single chunk.
 */
export function splitIntoChunks(text: string, maxLength: number): string[] {
    const normalized = (text ?? "").replace(/\s+/g, " ").trim();
    if (!normalized) return [];
    if (maxLength < 4 || normalized.length <= maxLength) return [normalized];

    const chunks: string[] = [];
    let remaining = normalized;

    while (remaining.length > maxLength) {
        let cut = remaining.lastIndexOf(" ", maxLength);
        if (cut < Math.floor(maxLength / 2)) cut = maxLength;

        // Never cut a surrogate pair in half.
        const lastCode = remaining.charCodeAt(cut - 1);
        if (lastCode >= 0xd800 && lastCode <= 0xdbff) cut--;

        chunks.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
    }
    if (remaining) chunks.push(remaining);

    return chunks;
}

/** Picks the chunk that should be visible `elapsedMs` into a line lasting `durationMs`. */
export function pickChunk(chunks: string[], elapsedMs: number, durationMs: number): string {
    if (chunks.length === 0) return "";
    if (chunks.length === 1) return chunks[0];

    const duration = Math.max(1, durationMs);
    const ratio = Math.min(Math.max(elapsedMs / duration, 0), 0.9999);
    return chunks[Math.floor(ratio * chunks.length)];
}

const BRACKET_NOISE = /\s*[(\[][^)\]]*\b(?:feat\.?|ft\.?|with|remaster\w*|version|edit|mix|live|mono|stereo|deluxe|bonus|radio|extended|acoustic|instrumental|sped up|slowed|nightcore)\b[^)\]]*[)\]]/gi;
const DASH_NOISE = /\s+-\s+.*\b(?:remaster\w*|version|edit|mix|live|mono|stereo|deluxe|bonus|radio|extended|acoustic|instrumental|sped up|slowed|nightcore)\b.*$/i;

/**
 * Strips release noise from a Spotify track title so LRCLIB has a better chance to match it:
 * "Song (feat. X)", "Song - Remastered 2011", "Song [Radio Edit]" → "Song".
 * Falls back to the original title if nothing sensible is left.
 */
export function cleanTrackTitle(title: string): string {
    if (!title) return "";

    const cleaned = title
        .replace(BRACKET_NOISE, "")
        .replace(DASH_NOISE, "")
        .replace(/\s{2,}/g, " ")
        .trim();

    return cleaned.length >= 2 ? cleaned : title.trim();
}
