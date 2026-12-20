/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Per-line translation with a memory + IndexedDB cache, so every lyric line is translated once.
 */

import { get as dataGet, set as dataSet } from "@api/DataStore";
import { PluginNative } from "@utils/types";

const Native = VencordNative.pluginHelpers.SpotifyLyricsStatus as PluginNative<typeof import("./native")>;

const CACHE_LIMIT = 600;
const PERSIST_PREFIX = "SpotifyLyricsStatus_tr_v1:";

const memory = new Map<string, string>();
const pending = new Set<string>();

function cacheKey(text: string, lang: string): string {
    return `${lang}\u0000${text}`;
}

function remember(key: string, translation: string) {
    memory.delete(key);
    memory.set(key, translation);
    while (memory.size > CACHE_LIMIT) {
        const oldest = memory.keys().next().value;
        if (oldest === undefined) break;
        memory.delete(oldest);
    }
}

/** Synchronous memory lookup. undefined means "not translated yet". */
export function getCachedTranslation(text: string, lang: string): string | undefined {
    return memory.get(cacheKey(text, lang));
}

/** Translates one lyric line and caches the result in memory and IndexedDB. Returns null while pending or on failure. */
export async function requestTranslation(text: string, lang: string): Promise<string | null> {
    const key = cacheKey(text, lang);
    const cached = memory.get(key);
    if (cached !== undefined) return cached;
    if (pending.has(key)) return null;

    pending.add(key);
    try {
        try {
            const saved = await dataGet<string>(PERSIST_PREFIX + key);
            if (typeof saved === "string" && saved) {
                remember(key, saved);
                return saved;
            }
        } catch { /* IndexedDB unavailable: just translate again */ }

        const res = await Native.translateLine(text, lang);
        if (res.status !== 200) return null;

        const data = JSON.parse(res.body);
        const translation = typeof data?.translation === "string" ? data.translation.trim() : "";
        if (!translation) return null;

        remember(key, translation);
        dataSet(PERSIST_PREFIX + key, translation).catch(() => { });
        return translation;
    } catch {
        return null;
    } finally {
        pending.delete(key);
    }
}
