/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Synced lyrics client: LRCLIB first (exact lookups, cleaned-title retries, scored fuzzy search),
 * Lyrica as fallback. Results are cached in memory and in IndexedDB so replays are instant.
 */

import { del as dataDel, get as dataGet, keys as dataKeys, set as dataSet } from "@api/DataStore";
import { Logger } from "@utils/Logger";
import { PluginNative } from "@utils/types";

import { LyricLine, parseLrc, parseTimedLines, TimedLineInput } from "./lrc";
import type { CurrentTrack } from "./spotify";
import { cleanTrackTitle } from "./text";

const Native = VencordNative.pluginHelpers.SpotifyLyricsStatus as PluginNative<typeof import("./native")>;

const logger = new Logger("SpotifyLyricsStatus");

export type LyricsSource = "lrclib" | "lyrica";

export interface LyricsResult {
    /** Timed lyric lines. Empty when no provider has synced lyrics for the track. */
    lines: LyricLine[];
    instrumental: boolean;
    /** True when a provider knows the track at all (even if it only has plain, unsynced lyrics). */
    found: boolean;
    /** True when the lookup could not be completed (network/HTTP error) and should be retried later. */
    failed: boolean;
    source: LyricsSource | null;
}

interface LrclibRecord {
    trackName?: string | null;
    artistName?: string | null;
    albumName?: string | null;
    duration?: number | null;
    instrumental?: boolean | null;
    plainLyrics?: string | null;
    syncedLyrics?: string | null;
}

interface LyricaResponse {
    status?: string;
    data?: {
        timed_lyrics?: TimedLineInput[];
    };
}

interface PersistedLyrics {
    savedAt: number;
    result: LyricsResult;
}

const CACHE_LIMIT = 50;
const PERSIST_PREFIX = "SpotifyLyricsStatus_lyrics_v1:";
/** Found lyrics rarely change; "nothing found" is retried after half a day in case the track got added. */
const POSITIVE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 12 * 60 * 60 * 1000;

const cache = new Map<string, LyricsResult>();

function emptyResult(found: boolean, failed = false): LyricsResult {
    return { lines: [], instrumental: false, found, failed, source: null };
}

function remember(key: string, result: LyricsResult): LyricsResult {
    cache.delete(key);
    cache.set(key, result);
    while (cache.size > CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
    }

    // Transient failures are never cached; everything else survives restarts.
    if (!result.failed) {
        const entry: PersistedLyrics = { savedAt: Date.now(), result };
        dataSet(PERSIST_PREFIX + key, entry).catch(() => { });
    }

    return result;
}

async function loadPersisted(key: string): Promise<LyricsResult | null> {
    try {
        const saved = await dataGet<PersistedLyrics>(PERSIST_PREFIX + key);
        if (!saved?.result) return null;

        const age = Date.now() - saved.savedAt;
        const ttl = saved.result.lines.length ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
        if (age > ttl) return null;

        return saved.result;
    } catch {
        return null;
    }
}

/** Synchronous memory-only cache peek (used to avoid a pointless restore write on track change). */
export function peekCachedLyrics(trackId: string): LyricsResult | undefined {
    return cache.get(trackId);
}

/** Drops a track from both caches (used by the "refresh lyrics" toolbox action). */
export function forgetLyrics(key: string) {
    cache.delete(key);
    dataDel(PERSIST_PREFIX + key).catch(() => { });
}

/** Deletes expired entries from the IndexedDB lyrics cache (run once on plugin start). */
export async function prunePersistedLyrics() {
    try {
        const allKeys = await dataKeys<string>();
        let checked = 0;

        for (const key of allKeys) {
            if (typeof key !== "string" || !key.startsWith(PERSIST_PREFIX)) continue;
            if (++checked > 400) break;

            const saved = await dataGet<PersistedLyrics>(key);
            if (!saved?.result) {
                await dataDel(key).catch(() => { });
                continue;
            }

            const age = Date.now() - saved.savedAt;
            const ttl = saved.result.lines.length ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
            if (age > ttl) await dataDel(key).catch(() => { });
        }
    } catch { /* IndexedDB unavailable */ }
}

async function request(path: string): Promise<{ status: number; data: any; }> {
    const res = await Native.fetchLrclib(path);
    if (res.status < 200 || res.status >= 300) return { status: res.status, data: null };

    try {
        return { status: res.status, data: JSON.parse(res.body) };
    } catch {
        return { status: -1, data: null };
    }
}

function toResult(record: LrclibRecord | null | undefined): LyricsResult {
    if (!record) return emptyResult(false);

    const lines = record.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
    return {
        lines,
        instrumental: !!record.instrumental,
        found: true,
        failed: false,
        source: lines.length ? "lrclib" : null,
    };
}

function normalize(value: string | null | undefined): string {
    return (value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

function scoreRecord(record: LrclibRecord, track: CurrentTrack): number {
    let score = 0;

    if (record.syncedLyrics) score += 1000;
    if (record.instrumental) score += 5;

    if (track.durationMs > 0 && record.duration) {
        const diffSec = Math.abs(record.duration * 1000 - track.durationMs) / 1000;
        if (diffSec <= 1.5) score += 150;
        else if (diffSec <= 4) score += 60;
        else score -= Math.min(diffSec, 120);
    }

    if (record.albumName && track.album && normalize(record.albumName) === normalize(track.album)) {
        score += 60;
    }

    if (record.artistName) {
        const recordArtists = normalize(record.artistName);
        for (const artist of track.artists) {
            const normalized = normalize(artist);
            if (normalized && recordArtists.includes(normalized)) score += 25;
        }
    }

    const recordTitle = normalize(record.trackName);
    const ourTitle = normalize(track.title);
    if (recordTitle && ourTitle) {
        if (recordTitle === ourTitle) score += 40;
        else if (recordTitle.includes(ourTitle) || ourTitle.includes(recordTitle)) score += 15;
    }

    return score;
}

function buildGetPath(track: CurrentTrack, title: string, artistName: string): string {
    const params = new URLSearchParams({ track_name: title, artist_name: artistName });
    if (track.album) params.set("album_name", track.album);
    if (track.durationMs > 0) params.set("duration", String(Math.round(track.durationMs / 1000)));
    return `/api/get?${params}`;
}

function pickBest(candidates: LrclibRecord[], track: CurrentTrack): LrclibRecord {
    let best = candidates[0];
    let bestScore = -Infinity;
    for (const candidate of candidates) {
        const score = scoreRecord(candidate, track);
        if (score > bestScore) {
            bestScore = score;
            best = candidate;
        }
    }
    return best;
}

async function lookupLrclib(track: CurrentTrack): Promise<LyricsResult> {
    const titles = [track.title];
    const cleaned = cleanTrackTitle(track.title);
    if (cleaned && cleaned.toLowerCase() !== track.title.toLowerCase()) titles.push(cleaned);

    const artists = track.artists.length > 1
        ? [track.artist, track.artists[0]]
        : [track.artist || track.artists[0] || ""];

    let sawNetworkError = false;

    // 1) Exact lookups: raw title first, then the cleaned title, with all artists and the primary one.
    for (const title of titles) {
        for (const artist of artists) {
            if (!artist) continue;
            const res = await request(buildGetPath(track, title, artist));
            if (res.status === 200 && res.data) return toResult(res.data);
            if (res.status === -1) sawNetworkError = true;
        }
    }

    // 2) Fuzzy search: track_name + artist_name for each title, then a free-text query.
    const queries: URLSearchParams[] = [];
    for (const title of titles) {
        const params = new URLSearchParams({ track_name: title });
        if (track.artists[0]) params.set("artist_name", track.artists[0]);
        queries.push(params);
    }
    queries.push(new URLSearchParams({ q: `${cleaned || track.title} ${track.artists[0] ?? ""}`.trim() }));

    for (const params of queries) {
        const res = await request(`/api/search?${params}`);
        if (res.status === -1) {
            sawNetworkError = true;
            continue;
        }
        if (res.status !== 200 || !Array.isArray(res.data) || res.data.length === 0) continue;

        return toResult(pickBest(res.data as LrclibRecord[], track));
    }

    return sawNetworkError ? emptyResult(false, true) : emptyResult(false);
}

/** Fallback provider: Lyrica returns timed lines ({ text, start_time }) for many tracks LRCLIB lacks. */
async function fetchLyrica(track: CurrentTrack): Promise<LyricsResult | null> {
    const artist = track.artists[0];
    if (!artist) return null;

    const res = await Native.fetchLyrica(artist, track.title);
    if (res.status !== 200) return null;

    let data: LyricaResponse;
    try {
        data = JSON.parse(res.body);
    } catch {
        return null;
    }
    if (data?.status !== "success") return null;

    const lines = parseTimedLines(data.data?.timed_lyrics);
    if (!lines.length) return null;

    return { lines, instrumental: false, found: true, failed: false, source: "lyrica" };
}

export async function getLyrics(track: CurrentTrack): Promise<LyricsResult> {
    const key = track.id || `${track.title}::${track.artist}`;

    const cached = cache.get(key);
    if (cached) return cached;

    const persisted = await loadPersisted(key);
    if (persisted) {
        cache.set(key, persisted);
        return persisted;
    }

    try {
        const lrclibResult = await lookupLrclib(track);
        if (lrclibResult.lines.length) return remember(key, lrclibResult);

        const lyricaResult = await fetchLyrica(track);
        if (lyricaResult) return remember(key, lyricaResult);

        // LRCLIB knew the track but had no synced lyrics: keep that info for the diagnostics panel.
        if (lrclibResult.found) return remember(key, lrclibResult);

        // Nothing found anywhere. Only a clean "not found" is cached; transient failures are retried.
        if (!lrclibResult.failed) return remember(key, emptyResult(false));

        return emptyResult(false, true);
    } catch (e) {
        logger.error("Lyrics lookup threw", e);
        return emptyResult(false, true);
    }
}
