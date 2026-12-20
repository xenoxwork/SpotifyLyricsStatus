/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Current Spotify playback state.
 *
 * Primary source: Vencord's SpotifyControls store, which receives Discord's SPOTIFY_PLAYER_STATE
 * events and interpolates the playback position between them (so pause/seek are accurate).
 * Fallback: Discord's own "Listening to Spotify" presence activity, used when the store is empty.
 */

import { SpotifyStore as VencordSpotifyStore } from "@plugins/spotifyControls/SpotifyStore";
import { ActivityType } from "@vencord/discord-types/enums";
import { PresenceStore, UserStore } from "@webpack/common";

export interface CurrentTrack {
    /** Spotify track id when available, otherwise a stable "title::artist" key. */
    id: string;
    title: string;
    artists: string[];
    /** Artists joined with ", " (what LRCLIB expects as artist_name). */
    artist: string;
    album: string;
    durationMs: number;
    /** Position at the moment getCurrentTrack() was called; may exceed durationMs if playback overshoots. */
    positionMs: number;
    isPlaying: boolean;
    source: "spotifyStore" | "presence";
}

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(Math.max(value, min), max);
}

interface RawSpotifyTrack {
    id?: string;
    name?: string;
    artists?: { name?: string; }[];
    album?: { name?: string; };
    duration?: number;
}

function buildTrack(raw: RawSpotifyTrack, isPlaying: boolean, positionMs: number, source: CurrentTrack["source"]): CurrentTrack | null {
    const title = raw.name?.trim();
    if (!title) return null;

    const artists = (raw.artists ?? []).map(a => a.name?.trim() ?? "").filter(Boolean);
    const durationMs = Math.max(0, raw.duration ?? 0);

    return {
        id: raw.id || `${title}::${artists.join(",")}`,
        title,
        artists,
        artist: artists.join(", "),
        album: raw.album?.name?.trim() ?? "",
        durationMs,
        positionMs: Math.max(0, positionMs),
        isPlaying,
        source,
    };
}

function readFromSpotifyControls(): CurrentTrack | null {
    try {
        const track = VencordSpotifyStore.track;
        if (!track) return null;

        return buildTrack(track, !!VencordSpotifyStore.isPlaying, VencordSpotifyStore.position, "spotifyStore");
    } catch {
        return null;
    }
}

function readFromPresence(): CurrentTrack | null {
    try {
        const me = UserStore.getCurrentUser();
        if (!me?.id) return null;

        const activities = PresenceStore.getActivities(me.id) ?? [];
        const activity = activities.find(a =>
            a.type === ActivityType.LISTENING && (a.name === "Spotify" || (a.id ?? "").startsWith("spotify:"))
        );
        if (!activity?.details) return null;

        const now = Date.now();
        const start = Number(activity.timestamps?.start ?? 0);
        const end = Number(activity.timestamps?.end ?? 0);
        const durationMs = start > 0 && end > start ? end - start : 0;

        const title = activity.details.trim();
        const artist = (activity.state ?? "").trim();

        return {
            id: activity.sync_id || `${title}::${artist}`,
            title,
            artists: artist ? artist.split(/\s*,\s*/).filter(Boolean) : [],
            artist,
            album: activity.assets?.large_text?.trim() ?? "",
            durationMs,
            positionMs: start > 0 ? Math.max(0, now - start) : 0,
            isPlaying: durationMs === 0 || now < end + 1500,
            source: "presence",
        };
    } catch {
        return null;
    }
}

export function getCurrentTrack(): CurrentTrack | null {
    return readFromSpotifyControls() ?? readFromPresence();
}
