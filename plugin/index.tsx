/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Shows the lyric line currently playing on Spotify in your Discord custom status.
 * Track comes from Discord's Spotify integration, synced lyrics from LRCLIB (fallback: Lyrica),
 * and the status is written through Discord's own custom status setting.
 */

import { get as dataGet, set as dataSet } from "@api/DataStore";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { showToast, StreamerModeStore, useEffect, useState } from "@webpack/common";

import { INTEGRITY, integrityPayload } from "./integrity";
import { forgetLyrics, getLyrics, LyricsResult, peekCachedLyrics, prunePersistedLyrics } from "./lyrics";
import { getLineAt, LyricLine } from "./lrc";
import { decidePause } from "./pause";
import { CurrentTrack, getCurrentTrack } from "./spotify";
import { CustomStatusValue, readCustomStatus, writeCustomStatus } from "./status";
import { formatClock, formatProgress, formatTemplate, MAX_STATUS_LENGTH, normalizeStatusText, pickChunk, pickStatusPhase, splitIntoChunks } from "./text";
import { getCachedTranslation, requestTranslation } from "./translate";
import { applyUpdate, checkForUpdate, relaunchDiscord, UpdateCheck } from "./updater";

const logger = new Logger("SpotifyLyricsStatus");

const Native = VencordNative.pluginHelpers.SpotifyLyricsStatus as PluginNative<typeof import("./native")>;

export const PLUGIN_VERSION = "1.8.5";

/** Built-in "now playing" line: shown until the lyrics arrive and when a song has none. */
const DEFAULT_FALLBACK_FORMAT = "🎵 {title} — {artist}";

type IntegrityStatus = "checking" | "verified" | "failed" | "unsupported";
let integrityStatus: IntegrityStatus = "checking";

function base64ToBytes(base64: string): Uint8Array {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

/**
 * Verifies the embedded authorship manifest against the author's Ed25519 public key.
 * Tamper-evident: a modified copy cannot produce a valid signature without the private key.
 */
async function verifyIntegrity() {
    try {
        const key = await crypto.subtle.importKey(
            "raw",
            base64ToBytes(INTEGRITY.publicKey) as BufferSource,
            { name: "Ed25519" },
            false,
            ["verify"]
        );
        const ok = await crypto.subtle.verify(
            "Ed25519",
            key,
            base64ToBytes(INTEGRITY.signature) as BufferSource,
            new TextEncoder().encode(integrityPayload())
        );
        // The signed manifest must also describe exactly this build (version + author).
        const consistent = ok && INTEGRITY.version === PLUGIN_VERSION && INTEGRITY.author === "kutsalxenox";
        integrityStatus = consistent ? "verified" : "failed";
    } catch {
        integrityStatus = "unsupported";
    }
    log(`Authorship signature: ${integrityStatus} (${INTEGRITY.author}, v${INTEGRITY.version}, fp ${INTEGRITY.fingerprint})`);
}

/** 250 ms keeps the displayed line within a quarter second of the music. */
const TICK_MS = 250;
/** Status updates that may go out back-to-back before the interval throttle kicks in. */
const BURST_UPDATES = 2;
const LYRICS_RETRY_MS = 20_000;
/** Ignore manual-edit detection this long after our own write, while Discord's setting store settles. */
const MANUAL_CHECK_GRACE_MS = 3_000;
/** A status that differs from ours must stay different this long before we treat it as a manual edit. */
const MANUAL_CONFIRM_MS = 2_500;
/** Discord's settings proto is still loading right after startup; never treat early mismatches as manual edits. */
const STARTUP_GRACE_MS = 20_000;
/** Stop re-applying our line if Discord keeps snapping the status back. */
const MAX_REVERTS = 5;
/** Treat playback as finished when the position runs this far past the track duration. */
const OVERSHOOT_MS = 10_000;
/** Sliding window for the hard writes-per-minute cap. */
const RATE_WINDOW_MS = 60_000;
/** Back off this long after a failed status write; doubles on every consecutive failure. */
const WRITE_BACKOFF_BASE_MS = 15_000;
const WRITE_BACKOFF_MAX_MS = 120_000;
/** Minimum writes-per-minute setting (the slider cannot go lower). */
const MIN_RATE_CAP = 6;

const PERSIST_KEY = "SpotifyLyricsStatus_state_v1";
/** Synchronous mirror of the last text we wrote, readable before IndexedDB (the persisted state) has loaded. */
const OUR_TEXT_KEY = "SpotifyLyricsStatus_ourText";

function rememberOurText(text: string | null) {
    try {
        if (text) window.localStorage.setItem(OUR_TEXT_KEY, text);
        else window.localStorage.removeItem(OUR_TEXT_KEY);
    } catch { /* storage blocked: the persisted state still covers it */ }
}

function readOurText(): string {
    try {
        return window.localStorage.getItem(OUR_TEXT_KEY) ?? "";
    } catch {
        return "";
    }
}

export const settings = definePluginSettings({
    statusFormat: {
        type: OptionType.STRING,
        description: "Çalınan satır için durum şablonu. Değişkenler: {lyrics}, {original}, {progress}, {prev}, {next}, {elapsed}, {remaining}, {title}, {artist}, {album}",
        default: "{lyrics}",
        placeholder: "{lyrics}",
    },
    syncOffsetMs: {
        type: OptionType.SLIDER,
        description: "Söz senkron kayması (ms). Bluetooth kulaklıkta ses gecikirse +200…+400 deneyin; söz erken geliyorsa negatif değer",
        markers: [-1000, -750, -500, -250, 0, 250, 500, 750, 1000],
        default: 0,
        stickToMarkers: true,
    },
    translateEnabled: {
        type: OptionType.BOOLEAN,
        description: "Sözleri seçilen dile çevir (Google Translate). Açıkken {lyrics} çeviriyi, {original} orijinal satırı verir",
        default: true,
    },
    translateTo: {
        type: OptionType.SELECT,
        description: "Çeviri dili (translateEnabled açıkken). Çeviri gelene kadar orijinal satır görünür",
        options: [
            { label: "Türkçe", value: "tr", default: true },
            { label: "English", value: "en" },
            { label: "Deutsch", value: "de" },
            { label: "Français", value: "fr" },
            { label: "Español", value: "es" },
            { label: "Italiano", value: "it" },
            { label: "Português", value: "pt" },
            { label: "Русский", value: "ru" },
            { label: "العربية", value: "ar" },
            { label: "日本語", value: "ja" },
            { label: "한국어", value: "ko" },
            { label: "中文 (简体)", value: "zh-cn" },
        ],
    },
    fallbackEnabled: {
        type: OptionType.BOOLEAN,
        description: "Sözler gelene kadar ve şarkıda söz yokken şarkı adını göster (kapatırsan o an kendi durumun korunur)",
        default: true,
    },
    fallbackFormat: {
        type: OptionType.STRING,
        description: "Sözler gelene kadar / söz yokken gösterilecek şablon (fallbackEnabled açıkken). Boş = varsayılan: 🎵 {title} — {artist}",
        default: DEFAULT_FALLBACK_FORMAT,
        placeholder: DEFAULT_FALLBACK_FORMAT,
    },
    introFormat: {
        type: OptionType.STRING,
        description: "Şarkının başında, ilk söz satırı başlayana kadar gösterilecek şablon (en fazla introSeconds saniye). Boş = kapalı",
        default: "",
        placeholder: "🎵 {title} — {artist}",
    },
    introSeconds: {
        type: OptionType.SLIDER,
        description: "Intro şablonunun gösterileceği en fazla süre (saniye). İlk söz satırı başlayınca hemen durur",
        markers: [3, 5, 8, 10, 15, 20, 30, 45, 60],
        default: 10,
        stickToMarkers: true,
    },
    emoji: {
        type: OptionType.STRING,
        description: "Durumun yanına eklenecek tek Unicode emoji (ör. 🎵). Boş = emoji yok",
        default: "",
        placeholder: "🎵",
    },
    scrollLongLines: {
        type: OptionType.BOOLEAN,
        description: "128 karakteri aşan uzun satırları kırpmak yerine satır süresi boyunca parça parça kaydırarak göster",
        default: true,
    },
    minUpdateIntervalSec: {
        type: OptionType.SLIDER,
        description: "İki durum güncellemesi arasındaki en kısa süre (saniye). 1 = her söz satırında anında güncelle",
        markers: [1, 1.5, 2, 3, 4, 5, 8, 10, 15, 20, 30],
        default: 1,
        stickToMarkers: true,
    },
    maxUpdatesPerMinute: {
        type: OptionType.SLIDER,
        description: "Dakikada en fazla durum yazımı (Discord hız sınırına takılmamak için güvenlik tavanı). Varsayılan 30",
        markers: [10, 15, 20, 30, 40, 50, 60],
        default: 30,
        stickToMarkers: true,
    },
    restoreOnPause: {
        type: OptionType.BOOLEAN,
        description: "Müzik duraklatılınca önceki durumuna geri dön",
        default: true,
    },
    pauseGraceSec: {
        type: OptionType.SLIDER,
        description: "Duraklama toleransı (saniye): müzik bu kadar kısa süre duraklarsa durum değişmez (kısa duraklamada/şarkı arasında titremez). 0 = hemen geri dön",
        markers: [0, 1, 2, 3, 5, 8, 10, 15, 20, 30],
        default: 3,
        stickToMarkers: true,
    },
    restoreOnStop: {
        type: OptionType.BOOLEAN,
        description: "Plugin kapatılınca önceki durumuna geri dön",
        default: true,
    },
    respectManualStatus: {
        type: OptionType.BOOLEAN,
        description: "Durumunu elle değiştirirsen bir sonraki şarkıya kadar bekle (elle yazdığını ezme)",
        default: true,
    },
    pauseInStreamerMode: {
        type: OptionType.BOOLEAN,
        description: "Yayıncı modu açıkken duruma dokunma (ne dinlediğin görünmesin)",
        default: true,
    },
    updateRepo: {
        type: OptionType.STRING,
        description: "Uzak güncelleme için GitHub deposu (owner/repo). update.json bu depodan çekilir",
        default: "xenoxwork/SpotifyLyricsStatus",
        placeholder: "xenoxwork/SpotifyLyricsStatus",
    },
    updateBranch: {
        type: OptionType.STRING,
        description: "Güncelleme dosyasının bulunduğu dal",
        default: "main",
        placeholder: "main",
    },
    autoCheckUpdates: {
        type: OptionType.BOOLEAN,
        description: "Açılışta güncelleme kontrolü yap (saatte en fazla bir kez bildirim)",
        default: true,
    },
    shareAnonymousStats: {
        type: OptionType.BOOLEAN,
        description: "10 dakikalık dilimlerde anonim sayaç pingi gönder — sitedeki 'şu an aktif' sayısı için (hiçbir kimlik gönderilmez)",
        default: true,
    },
    debug: {
        type: OptionType.BOOLEAN,
        description: "Konsola ayrıntılı log yaz",
        default: false,
    },
});

interface PersistedState {
    previousStatus: CustomStatusValue | null;
    lastWrittenText: string | null;
    /** Last texts we wrote (lets a later session tell our own line apart from the user's status). */
    recentWrites?: string[];
    /** 2 = written by a version that never saves our own line as the previous status. */
    v?: number;
}

interface RuntimeState {
    /** The user's own custom status, saved when we take over and restored when we let go. */
    previousStatus: CustomStatusValue | null;
    hasPrevious: boolean;
    /** Last text we wrote to the custom status, or null when the status is not ours right now. */
    lastWrittenText: string | null;
    lastWriteAt: number;
    /** Recently written texts, used to recognise Discord snapping the status back as a revert. */
    recentWrites: string[];
    /** Token bucket for status writes. */
    tokens: number;
    lastRefillAt: number;
    /** Timestamps of our writes in the last minute (hard rate cap). */
    writeTimes: number[];
    /** No status writes happen before this timestamp (exponential backoff after failures). */
    backoffUntil: number;
    /** Consecutive failed status writes. */
    failCount: number;
    activeTrackId: string | null;
    lyrics: LyricsResult | null;
    lyricsForTrackId: string | null;
    lyricsToken: number;
    lyricsFailedAt: number;
    /** Track for which the user changed their status by hand; we stay quiet until it changes. */
    manualPauseTrackId: string | null;
    /** When the current pause was first noticed (0 while the track is playing). */
    pausedSince: number;
    /** True once the persisted state from the previous session has been read (or given up on). */
    restoreDone: boolean;
    /** When the status first differed from what we wrote, used to confirm a manual edit. */
    manualMismatchSince: number;
    /** Consecutive times the status snapped back to a value that is not ours. */
    revertCount: number;
    writing: boolean;
    loading: boolean;
    startedAt: number;
    lastTrack: CurrentTrack | null;
}

function createInitialState(): RuntimeState {
    return {
        previousStatus: null,
        hasPrevious: false,
        lastWrittenText: null,
        lastWriteAt: 0,
        recentWrites: [],
        tokens: BURST_UPDATES,
        lastRefillAt: 0,
        writeTimes: [],
        backoffUntil: 0,
        failCount: 0,
        activeTrackId: null,
        lyrics: null,
        lyricsForTrackId: null,
        lyricsToken: 0,
        lyricsFailedAt: 0,
        manualPauseTrackId: null,
        pausedSince: 0,
        restoreDone: false,
        manualMismatchSince: 0,
        revertCount: 0,
        writing: false,
        loading: false,
        startedAt: 0,
        lastTrack: null,
    };
}

const state: RuntimeState = createInitialState();
let timer: ReturnType<typeof setInterval> | undefined;
let updateCheckTimer: ReturnType<typeof setTimeout> | undefined;
let heartbeatStartTimer: ReturnType<typeof setTimeout> | undefined;
let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

function log(...args: any[]) {
    if (settings.store.debug) logger.info(...args);
}

function persistState() {
    const snapshot: PersistedState = {
        previousStatus: state.previousStatus,
        lastWrittenText: state.lastWrittenText,
        recentWrites: state.recentWrites.slice(-6),
        v: 2,
    };
    dataSet(PERSIST_KEY, snapshot).catch(() => { });
}

/**
 * After a crash or force quit, Discord still shows the last line we wrote. Recover the user's real
 * saved status from the previous session so we don't mistake our own line for theirs.
 */
async function restorePersistedState() {
    try {
        const saved = await dataGet<PersistedState>(PERSIST_KEY);
        if (!saved?.lastWrittenText) return;

        const current = readCustomStatus();
        const currentText = current?.text ?? "";
        const last = saved.lastWrittenText;
        const recent = saved.recentWrites ?? [];
        // Our own lines from the previous session: the last one written, or any of the last few (Discord can
        // still be showing an earlier one of ours when the new session starts).
        const oursNow = currentText !== "" && (currentText === last || recent.includes(currentText));

        if (currentText === last || oursNow) {
            let prev = saved.previousStatus ?? null;
            // Older versions could save our own line as the "previous status". A save without the v2 stamp is
            // distrusted once, and a previous status that is one of our writes is dropped.
            const prevOurs = prev !== null && (prev.text === last || recent.includes(prev.text));
            if (saved.v !== 2 || prevOurs) prev = null;
            state.previousStatus = prev;
            state.hasPrevious = true;
            state.lastWrittenText = currentText === last ? last : null;
            if (currentText === last) {
                rememberOurText(last);
                state.recentWrites.push(last);
            } else {
                rememberOurText(currentText);
            }
            persistState();
            log("Recovered state from the previous session");
        }
    } catch (e) {
        logger.error("Could not load persisted state", e);
    } finally {
        state.restoreDone = true;
    }
}

function getMinIntervalMs(): number {
    const seconds = Number(settings.store.minUpdateIntervalSec);
    const base = Math.max(0.5, Number.isFinite(seconds) ? seconds : 1) * 1000;
    // ±10% jitter so the write cadence never looks like a metronome.
    return base * (0.9 + Math.random() * 0.2);
}

function getMaxUpdatesPerMinute(): number {
    const value = Number(settings.store.maxUpdatesPerMinute);
    return Math.max(MIN_RATE_CAP, Number.isFinite(value) ? value : 30);
}

function refillTokens(now: number) {
    if (state.tokens >= BURST_UPDATES) {
        state.lastRefillAt = now;
        return;
    }

    const interval = getMinIntervalMs();
    const gained = Math.floor((now - state.lastRefillAt) / interval);
    if (gained <= 0) return;

    state.tokens = Math.min(BURST_UPDATES, state.tokens + gained);
    state.lastRefillAt = state.tokens >= BURST_UPDATES ? now : state.lastRefillAt + gained * interval;
}

/**
 * Write permission gate: exponential backoff after failures, a hard sliding-window cap per minute
 * and the interval token bucket. Keeps the plugin far below Discord's gateway limits (120 events/60 s).
 */
function takeToken(now: number): boolean {
    if (now < state.backoffUntil) return false;

    const cutoff = now - RATE_WINDOW_MS;
    while (state.writeTimes.length && state.writeTimes[0] < cutoff) state.writeTimes.shift();
    if (state.writeTimes.length >= getMaxUpdatesPerMinute()) return false;

    refillTokens(now);
    if (state.tokens <= 0) return false;
    state.tokens--;
    return true;
}

interface ExtraTemplateVars {
    progress?: string;
    prev?: string;
    next?: string;
    elapsed?: string;
    remaining?: string;
}

function buildText(template: string, track: CurrentTrack, lyricsText?: string, originalText?: string, extra?: ExtraTemplateVars): string {
    return normalizeStatusText(formatTemplate(template, {
        lyrics: lyricsText ?? "",
        original: originalText ?? lyricsText ?? "",
        progress: extra?.progress ?? "",
        prev: extra?.prev ?? "",
        next: extra?.next ?? "",
        elapsed: extra?.elapsed ?? "",
        remaining: extra?.remaining ?? "",
        title: track.title,
        artist: track.artist,
        album: track.album,
    }));
}

/** Positive values delay the lyrics (audio arrives late, e.g. Bluetooth headphones). */
function getSyncOffsetMs(): number {
    const value = Number(settings.store.syncOffsetMs);
    return Number.isFinite(value) ? value : 0;
}

const LANGUAGE_CODE = /^[a-z]{2,3}(?:-[a-z]{2,4})?$/;

function getTargetLanguage(): string {
    if (!settings.store.translateEnabled) return "";
    const lang = (settings.store.translateTo ?? "").trim().toLowerCase();
    return LANGUAGE_CODE.test(lang) ? lang : "";
}

/**
 * Warms the translation cache for the current and next few lines, so a line is already translated
 * by the time it starts playing (no original→translation flicker on screen).
 */
function prefetchTranslations(lyrics: LyricsResult, positionMs: number) {
    const lang = getTargetLanguage();
    if (!lang || !lyrics.lines.length) return;

    const current = getLineAt(lyrics.lines, positionMs);
    const startIndex = current ? Math.max(0, lyrics.lines.indexOf(current)) : 0;
    const endIndex = Math.min(lyrics.lines.length, startIndex + 5);

    for (let i = startIndex; i < endIndex; i++) {
        const text = lyrics.lines[i].text;
        if (getCachedTranslation(text, lang) === undefined) {
            void requestTranslation(text, lang);
        }
    }
}

/**
 * Builds the status for a lyric line. When translation is enabled, {lyrics} becomes the translated
 * line (the original is requested in the background and shown until it arrives). Lines longer than
 * Discord's 128-character limit are split into word-boundary chunks and rotated across the line's
 * duration instead of being cut off.
 */
function buildLineText(template: string, track: CurrentTrack, line: LyricLine, lyrics: LyricsResult, lyricPositionMs: number): string {
    const original = line.text;
    const lang = getTargetLanguage();
    let display = original;

    if (lang) {
        const cached = getCachedTranslation(original, lang);
        if (cached === undefined) {
            void requestTranslation(original, lang);
        } else {
            display = cached;
        }
    }

    const index = lyrics.lines.indexOf(line);
    const prevLine = index > 0 ? lyrics.lines[index - 1] : undefined;
    const nextLine = lyrics.lines[index + 1];
    const extra: ExtraTemplateVars = {
        progress: formatProgress(track.positionMs, track.durationMs),
        prev: prevLine?.text ?? "",
        next: nextLine?.text ?? "",
        elapsed: formatClock(track.positionMs),
        remaining: "-" + formatClock(Math.max(0, track.durationMs - track.positionMs)),
    };

    if (!settings.store.scrollLongLines) return buildText(template, track, display, original, extra);

    const overhead = normalizeStatusText(formatTemplate(template, {
        lyrics: "",
        original,
        progress: extra.progress,
        prev: extra.prev,
        next: extra.next,
        elapsed: extra.elapsed,
        remaining: extra.remaining,
        title: track.title,
        artist: track.artist,
        album: track.album,
    })).length;
    const available = Math.max(24, MAX_STATUS_LENGTH - overhead - 1);

    const chunks = splitIntoChunks(display, available);
    if (chunks.length <= 1) return buildText(template, track, display, original, extra);

    const duration = Math.max(1500, (nextLine ? nextLine.timeMs : line.timeMs + 6000) - line.timeMs);
    const chunk = pickChunk(chunks, lyricPositionMs - line.timeMs, duration);

    return buildText(template, track, chunk, original, extra);
}

function getIntroSeconds(): number {
    const value = Number(settings.store.introSeconds);
    return Number.isFinite(value) && value > 0 ? value : 0;
}

function getPauseGraceMs(): number {
    const value = Number(settings.store.pauseGraceSec);
    return Number.isFinite(value) && value > 0 ? value * 1000 : 0;
}

function desiredStatusText(track: CurrentTrack): string | null {
    const lyrics = state.lyricsForTrackId === track.id ? state.lyrics : null;
    const lyricPositionMs = track.positionMs + getSyncOffsetMs();
    const hasLines = !!lyrics?.lines.length;
    const line = hasLines ? getLineAt(lyrics!.lines, lyricPositionMs) : null;
    const phase = pickStatusPhase(hasLines, !!line, track.positionMs, getIntroSeconds());
    const extra: ExtraTemplateVars = {
        progress: formatProgress(track.positionMs, track.durationMs),
        elapsed: formatClock(track.positionMs),
        remaining: "-" + formatClock(Math.max(0, track.durationMs - track.positionMs)),
    };

    if (phase === "lyrics" && line) {
        const text = buildLineText(settings.store.statusFormat || "{lyrics}", track, line, lyrics!, lyricPositionMs);
        if (text) return text;
    }

    // Before the first lyric line: the "now playing" intro template, if one is set and still inside its window.
    if (phase === "intro") {
        const introTemplate = settings.store.introFormat?.trim();
        if (introTemplate) {
            const text = buildText(introTemplate, track, undefined, undefined, extra);
            if (text) return text;
        }
    }

    // No lyric line to show yet (lyrics still loading, intro, or the song has none): the "now playing" line.
    // fallbackEnabled can switch it off; an empty fallbackFormat falls back to the built-in template, so
    // settings saved by older versions (where "" meant "off") start showing the song name too.
    if (!settings.store.fallbackEnabled) return null;
    const fallbackTemplate = settings.store.fallbackFormat?.trim() || DEFAULT_FALLBACK_FORMAT;

    return buildText(fallbackTemplate, track, undefined, undefined, extra) || null;
}

function capturePreviousStatus() {
    const current = readCustomStatus();
    const text = current?.text ?? "";
    // Our own line can still be on the status (after a restart before the persisted state has loaded, or a
    // restore that has not landed yet). That is not the user's status — keeping it would make every
    // restore write the old lyric back ("status goes back to the previous state").
    const ours = text !== ""
        && (text === state.lastWrittenText || state.recentWrites.includes(text) || text === readOurText());
    state.previousStatus = ours ? null : current;
    state.hasPrevious = true;
    persistState();
    log(ours ? "Status shows our own line; no previous status to keep" : "Saved previous custom status", JSON.stringify(state.previousStatus));
}

/** Takes our text off the status if it is still there, without forgetting the user's saved status. */
function releaseWrittenStatus() {
    if (state.lastWrittenText === null) return;

    const current = readCustomStatus();
    if ((current?.text ?? "") === state.lastWrittenText) {
        const previous = state.previousStatus;
        // Hold the write lock so a new lyric line can never be written before this restore lands.
        state.writing = true;
        state.writeTimes.push(Date.now());
        writeCustomStatus(previous?.text ? previous : null)
            .catch(e => logger.error("Failed to restore previous custom status", e))
            .finally(() => { state.writing = false; });
    }

    state.lastWrittenText = null;
    rememberOurText(null);
    state.manualMismatchSince = 0;
    state.revertCount = 0;
    persistState();
}

function restorePreviousStatus() {
    releaseWrittenStatus();
    state.hasPrevious = false;
    state.previousStatus = null;
    persistState();
}

async function pushStatus(text: string) {
    if (state.writing) return;
    state.writing = true;

    try {
        await writeCustomStatus({
            text,
            emojiId: "0",
            emojiName: (settings.store.emoji ?? "").trim(),
            expiresAtMs: "0",
            createdAtMs: String(Date.now()),
        });

        state.lastWrittenText = text;
        rememberOurText(text);
        state.lastWriteAt = Date.now();
        state.manualMismatchSince = 0;
        state.revertCount = 0;
        state.failCount = 0;
        state.backoffUntil = 0;
        state.writeTimes.push(state.lastWriteAt);
        while (state.writeTimes.length > 120) state.writeTimes.shift();

        state.recentWrites.push(text);
        if (state.recentWrites.length > 6) state.recentWrites.shift();

        persistState();
        log("Status updated:", text);
    } catch (e) {
        const delay = Math.min(WRITE_BACKOFF_MAX_MS, WRITE_BACKOFF_BASE_MS * 2 ** state.failCount);
        state.failCount = Math.min(state.failCount + 1, 8);
        state.backoffUntil = Date.now() + delay;
        state.tokens = 0;
        logger.error(`Failed to update custom status; backing off ${Math.round(delay / 1000)}s`, e);
    } finally {
        state.writing = false;
    }
}

/**
 * True when the custom status is no longer what we wrote and it really was the user editing it by hand.
 * - A status that snaps back to the user's saved status or to one of our recent lines is a revert
 *   (Discord's settings proto still loading at startup, a rejected save, …): we just write our line again.
 * - Unknown text has to survive MANUAL_CONFIRM_MS before we believe it is a manual edit.
 */
function isManualChange(track: CurrentTrack): boolean {
    if (!settings.store.respectManualStatus || state.lastWrittenText === null) return false;

    if (Date.now() - state.lastWriteAt <= MANUAL_CHECK_GRACE_MS) {
        state.manualMismatchSince = 0;
        return false;
    }

    const current = readCustomStatus();
    const currentText = current?.text ?? "";

    if (currentText === state.lastWrittenText) {
        state.manualMismatchSince = 0;
        state.revertCount = 0;
        return false;
    }

    const previousText = state.previousStatus?.text ?? "";

    // The user had no custom status and Discord shows none right now either: our write simply has not
    // landed yet (slow settings store, a failed write waiting for its backoff). Nothing of the user's
    // is at stake, so retry quietly — this must never count as a revert and never pause the track.
    if (currentText === "" && previousText === "") {
        state.manualMismatchSince = 0;
        return false;
    }

    const isRevert = currentText === previousText || state.recentWrites.includes(currentText);

    if (isRevert || Date.now() - state.startedAt < STARTUP_GRACE_MS) {
        // While a failed write is backing off there is nothing to re-apply yet: do not burn the revert budget.
        if (Date.now() < state.backoffUntil) return false;

        state.revertCount++;
        state.manualMismatchSince = 0;

        if (state.revertCount > MAX_REVERTS) {
            log("Custom status keeps reverting; pausing until the next track");
            state.manualPauseTrackId = track.id;
            return true;
        }

        log("Custom status reverted; re-applying", JSON.stringify({ current: currentText, written: state.lastWrittenText }));
        return false;
    }

    if (state.manualMismatchSince === 0) {
        state.manualMismatchSince = Date.now();
        log("Custom status differs from what we wrote; verifying before pausing", JSON.stringify({
            current: currentText,
            written: state.lastWrittenText,
            expiresAtMs: current?.expiresAtMs ?? null,
            createdAtMs: current?.createdAtMs ?? null,
            emojiName: current?.emojiName ?? null,
        }));
        return true;
    }
    if (Date.now() - state.manualMismatchSince < MANUAL_CONFIRM_MS) return true;

    log("Custom status was changed manually; pausing until the next track");
    state.previousStatus = current;
    state.hasPrevious = true;
    state.lastWrittenText = null;
    state.manualPauseTrackId = track.id;
    state.manualMismatchSince = 0;
    persistState();
    return true;
}

function handleNoPlayback(immediate = false) {
    if (state.activeTrackId === null) {
        state.pausedSince = 0;
        return;
    }

    // Pause grace: a short pause (seek, ad, the gap between two songs) keeps the lyric on screen.
    const { decision, since } = decidePause(state.pausedSince, Date.now(), immediate ? 0 : getPauseGraceMs());
    state.pausedSince = since;
    if (decision === "wait") return;

    log("Playback stopped or paused");
    state.pausedSince = 0;
    state.activeTrackId = null;
    state.lyrics = null;
    state.lyricsForTrackId = null;
    state.lyricsToken++;
    state.lyricsFailedAt = 0;
    state.manualPauseTrackId = null;

    if (settings.store.restoreOnPause) restorePreviousStatus();
}

async function loadLyrics(track: CurrentTrack, token: number) {
    const result = await getLyrics(track);
    if (token !== state.lyricsToken) return;

    state.lyrics = result;
    state.lyricsForTrackId = track.id;
    state.lyricsFailedAt = result.failed ? Date.now() : 0;

    log("Lyrics result", result.failed
        ? "lookup failed, will retry"
        : result.lines.length
            ? `${result.lines.length} synced lines (${result.source})`
            : result.found ? "no synced lyrics" : "not found");
}

function onTrackChange(track: CurrentTrack) {
    log(`Track changed: ${track.title} — ${track.artist} (${track.source})`);

    // Never leave the previous track's lyric on screen while the new track's lyrics load — unless the
    // new track's lyrics are already in the memory cache and a line replaces it on the next tick
    // (saves one status write / one Discord settings save per cached track change). With the "now playing"
    // fallback on, the fallback line replaces the old lyric directly: no flash of the user's own status.
    const cached = peekCachedLyrics(track.id || `${track.title}::${track.artist}`);
    const lineReadyNow = !!cached?.lines.length && !!getLineAt(cached.lines, track.positionMs);
    if (!lineReadyNow && !settings.store.fallbackEnabled) releaseWrittenStatus();

    state.activeTrackId = track.id;
    state.lyrics = null;
    state.lyricsForTrackId = null;
    state.lyricsFailedAt = 0;
    state.manualPauseTrackId = null;
    state.manualMismatchSince = 0;
    state.revertCount = 0;

    const token = ++state.lyricsToken;
    void loadLyrics(track, token);
}

function isFinished(track: CurrentTrack): boolean {
    return track.durationMs > 0 && track.positionMs > track.durationMs + OVERSHOOT_MS;
}

function tick() {
    if (state.loading) return;

    // Streamer mode: don't leak what the user is listening to (restores at once, no pause grace).
    if (settings.store.pauseInStreamerMode && StreamerModeStore.enabled) {
        handleNoPlayback(true);
        return;
    }

    const track = getCurrentTrack();
    state.lastTrack = track;

    if (!track || !track.isPlaying || isFinished(track)) {
        handleNoPlayback();
        return;
    }

    state.pausedSince = 0;
    if (track.id !== state.activeTrackId) onTrackChange(track);

    // The user's own status is captured once the persisted state of the previous session has loaded, so our
    // own last line can never be mistaken for it.
    if (!state.hasPrevious && state.restoreDone) capturePreviousStatus();

    // A transient lyrics failure is retried while the same track keeps playing.
    if (
        state.lyricsForTrackId !== track.id &&
        state.lyricsFailedAt !== 0 &&
        Date.now() - state.lyricsFailedAt > LYRICS_RETRY_MS
    ) {
        state.lyricsFailedAt = 0;
        const token = ++state.lyricsToken;
        void loadLyrics(track, token);
    }

    if (state.manualPauseTrackId === track.id) return;
    if (state.writing) return;

    if (state.lyricsForTrackId === track.id && state.lyrics?.lines.length) {
        prefetchTranslations(state.lyrics, track.positionMs);
    }

    const desired = desiredStatusText(track);
    if (desired === null) {
        // Nothing to show right now (e.g. the intro template ran out before the first lyric line):
        // hand the user's own status back instead of leaving the intro line up until the lyrics start.
        if (state.lastWrittenText !== null) releaseWrittenStatus();
        return;
    }
    if (desired === state.lastWrittenText) return;

    if (isManualChange(track)) return;
    if (!takeToken(Date.now())) return;

    void pushStatus(desired);
}

/** Vencord Toolbox action: throw away cached lyrics and fetch them again for the current track. */
function refreshCurrentTrackLyrics() {
    const track = state.lastTrack;
    if (!track) return;

    forgetLyrics(track.id || `${track.title}::${track.artist}`);
    state.lyrics = null;
    state.lyricsForTrackId = null;
    state.lyricsFailedAt = 0;
    state.manualPauseTrackId = null;

    const token = ++state.lyricsToken;
    void loadLyrics(track, token);
    log("Lyrics refreshed by user");
}

/** Vencord Toolbox action: give the user their own status back and stay quiet until the next track. */
function pauseAndRestoreStatus() {
    state.manualPauseTrackId = state.activeTrackId;
    restorePreviousStatus();
    log("Paused by user; previous status restored");
}

function formatTime(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return "0:00";
    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function describeLyrics(lyrics: LyricsResult | null): string {
    if (!lyrics) return "yükleniyor…";
    if (lyrics.failed) return "söz kaynağına ulaşılamadı (tekrar denenecek)";
    if (lyrics.lines.length) {
        return `${lyrics.lines.length} satır (senkron, ${lyrics.source === "lyrica" ? "Lyrica" : "LRCLIB"})`;
    }
    if (lyrics.instrumental) return "enstrümantal";
    if (lyrics.found) return "senkron söz yok";
    return "söz bulunamadı";
}

const LAST_UPDATE_CHECK_KEY = "SpotifyLyricsStatus_update_check_v2";
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const LAST_PING_KEY = "SpotifyLyricsStatus_ping_v2";

/** 10-minute UTC buckets: the site shows the current bucket, so one device is never counted twice. */
function getPingBucket(): string {
    const now = new Date();
    const minute = String(Math.floor(now.getUTCMinutes() / 10) * 10).padStart(2, "0");
    return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}${String(now.getUTCHours()).padStart(2, "0")}${minute}`;
}

/**
 * Anonymous active-user heartbeat: increments the current 10-minute UTC bucket at most once per bucket.
 * Nothing identifying is sent — no user id, no install id, no IP stored by us.
 */
async function sendHeartbeat() {
    if (!settings.store.shareAnonymousStats) return;

    try {
        const bucket = getPingBucket();
        const last = await dataGet<string>(LAST_PING_KEY);
        if (last === bucket) return;

        // Mark the bucket as used BEFORE the request: at most one ping per bucket, so a flaky
        // counter response (e.g. 500 after the increment) can never cause a retry that double-counts.
        await dataSet(LAST_PING_KEY, bucket);

        const ok = await Native.pingCounter(`active-${bucket}`);
        log("Heartbeat:", ok ? "ok" : "failed", bucket);
    } catch (e) {
        log("Heartbeat failed:", String(e));
    }
}

function getUpdateRepo(): string {
    return (settings.store.updateRepo ?? "").trim();
}

function getUpdateBranch(): string {
    return (settings.store.updateBranch ?? "main").trim() || "main";
}

/** Once every hour: look for a signed update on GitHub and tell the user about it. */
async function autoCheckForUpdate() {
    if (!settings.store.autoCheckUpdates || !getUpdateRepo()) return;

    try {
        const last = await dataGet<number>(LAST_UPDATE_CHECK_KEY);
        if (typeof last === "number" && Date.now() - last < UPDATE_CHECK_INTERVAL_MS) return;

        const result = await checkForUpdate(getUpdateRepo(), getUpdateBranch());
        log("Update check:", JSON.stringify(result));

        // Only a successful lookup counts towards the interval, so a typo in the repo name
        // or a temporary network error is retried on the next start.
        if (result.status === "ok") await dataSet(LAST_UPDATE_CHECK_KEY, Date.now());

        if (result.status === "ok" && result.available) {
            showToast({
                text: `SpotifyLyricsStatus güncellemesi var: v${result.latestVersion} — Ayarlar → Vencord → Plugins → SpotifyLyricsStatus`,
                variant: "success",
            });
        }
    } catch (e) {
        log("Update check failed:", String(e));
    }
}

/** Settings page panel: manual update check / install / restart. */
function UpdatePanel() {
    const [checking, setChecking] = useState(false);
    const [applying, setApplying] = useState(false);
    const [result, setResult] = useState<UpdateCheck | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const repo = getUpdateRepo();
    const branch = getUpdateBranch();

    async function onCheck() {
        setChecking(true);
        setMessage(null);
        setResult(await checkForUpdate(repo, branch));
        setChecking(false);
    }

    async function onApply() {
        setApplying(true);
        setMessage(null);
        const res = await applyUpdate(repo, branch);
        setApplying(false);
        setMessage(res.message);
        if (res.ok) setResult(null);
    }

    return (
        <div style={{ marginTop: 10 }}>
            <div>
                <b>Uzak güncelleme:</b> v{INTEGRITY.version} · {repo}@{branch}{" "}
                <Button size="small" onClick={onCheck} disabled={checking || applying}>
                    {checking ? "Kontrol ediliyor…" : "Güncellemeyi kontrol et"}
                </Button>
                {result?.available && (
                    <Button size="small" style={{ marginLeft: 6 }} onClick={onApply} disabled={applying}>
                        {applying ? "Güncelleniyor… (derleme ~30 sn)" : `v${result.latestVersion} sürümünü kur`}
                    </Button>
                )}
            </div>
            {result && (
                <div>
                    {result.status === "ok"
                        ? (result.available
                            ? `Yeni sürüm mevcut: v${result.latestVersion}${result.notes ? " — " + result.notes : ""}`
                            : `Güncel (v${result.currentVersion})`)
                        : `Kontrol edilemedi: ${result.error}`}
                </div>
            )}
            {message && (
                <div>
                    {message}{" "}
                    {message.includes("yeniden başlat") && (
                        <Button size="small" onClick={relaunchDiscord}>Discord'u yeniden başlat</Button>
                    )}
                </div>
            )}
        </div>
    );
}

/** Live diagnostics shown on the plugin's settings page. */
function LivePreview() {
    const [, setTick] = useState(0);

    useEffect(() => {
        const id = setInterval(() => setTick(t => t + 1), 1000);
        return () => clearInterval(id);
    }, []);

    const track = state.lastTrack;
    const lyrics = state.lyricsForTrackId === state.activeTrackId ? state.lyrics : null;
    const line = track && lyrics?.lines.length ? getLineAt(lyrics.lines, track.positionMs) : null;
    const current = readCustomStatus();
    const lang = getTargetLanguage();
    const translation = line && lang ? getCachedTranslation(line.text, lang) : undefined;
    const cutoff = Date.now() - RATE_WINDOW_MS;
    const writesLastMinute = state.writeTimes.filter(t => t >= cutoff).length;

    const integrityLabel = integrityStatus === "verified"
        ? `${INTEGRITY.author} ✓ (Ed25519 imzası doğrulandı) · parmak izi: ${INTEGRITY.fingerprint}`
        : integrityStatus === "checking"
            ? "kontrol ediliyor…"
            : integrityStatus === "unsupported"
                ? "bu istemcide doğrulanamadı (Ed25519 desteklenmiyor)"
                : "DOĞRULANAMADI — dosya değiştirilmiş olabilir";

    return (
        <div style={{ lineHeight: 1.6 }}>
            <div><b>SpotifyLyricsStatus</b> v{PLUGIN_VERSION} · <b>İmza:</b> {integrityLabel}</div>
            <div><b>Şarkı:</b> {track ? `${track.title} — ${track.artist}` : "—"}</div>
            <div><b>Konum:</b> {track ? `${formatTime(track.positionMs)} / ${formatTime(track.durationMs)}` : "—"}</div>
            <div><b>Sözler:</b> {describeLyrics(lyrics)}</div>
            <div><b>Aktif satır:</b> {line ? line.text : "—"}</div>
            <div><b>Çeviri ({lang || "kapalı"}):</b> {!lang ? "—" : !line ? "—" : translation ?? "(bekleniyor…)"}</div>
            <div><b>Şu anki durum:</b> {current?.text || "(boş)"}</div>
            <div><b>Yazım hızı (son 1 dk):</b> {writesLastMinute} / {getMaxUpdatesPerMinute()}</div>
            <UpdatePanel />
        </div>
    );
}

export default definePlugin({
    name: "SpotifyLyricsStatus",
    description: "Spotify'da çalan şarkının sözlerini Discord durumunda (custom status) satır satır gösterir",
    tags: ["Activity", "Media"],
    searchTerms: ["spotify", "lyrics", "song lyrics", "status", "söz", "şarkı sözü", "lrclib", "lyrica"],
    authors: [{ name: "kutsalxenox", id: 719161044798275636n }],
    dependencies: ["UserSettingsAPI"],
    enabledByDefault: true,
    requiresRestart: false,
    settings,

    toolboxActions: {
        "Sözleri yenile": () => refreshCurrentTrackLyrics(),
        "Durumu geri yükle ve duraklat": () => pauseAndRestoreStatus(),
    },

    start() {
        Object.assign(state, createInitialState());
        state.startedAt = Date.now();
        state.loading = true;
        void verifyIntegrity();
        void prunePersistedLyrics();
        updateCheckTimer = setTimeout(() => { void autoCheckForUpdate(); }, 10_000);
        heartbeatStartTimer = setTimeout(() => { void sendHeartbeat(); }, 15_000);
        // Check every minute; sendHeartbeat() only pings when the 10-minute bucket changes.
        heartbeatTimer = setInterval(() => { void sendHeartbeat(); }, 60 * 1000);
        timer = setInterval(tick, TICK_MS);
        void Promise.race([
            restorePersistedState(),
            // Never let a stuck IndexedDB keep the plugin idle.
            new Promise<void>(resolve => setTimeout(resolve, 3000)),
        ]).finally(() => {
            state.loading = false;
        });
    },

    stop() {
        if (timer !== undefined) {
            clearInterval(timer);
            timer = undefined;
        }
        if (updateCheckTimer !== undefined) {
            clearTimeout(updateCheckTimer);
            updateCheckTimer = undefined;
        }
        if (heartbeatTimer !== undefined) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = undefined;
        }
        if (heartbeatStartTimer !== undefined) {
            clearTimeout(heartbeatStartTimer);
            heartbeatStartTimer = undefined;
        }

        state.lyricsToken++;
        state.activeTrackId = null;

        if (settings.store.restoreOnStop) {
            restorePreviousStatus();
        } else {
            state.hasPrevious = false;
            state.previousStatus = null;
            state.lastWrittenText = null;
            persistState();
        }
    },

    settingsAboutComponent: LivePreview,
});
