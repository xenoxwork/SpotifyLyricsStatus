/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Pause grace window: a short pause (seeking, an ad, the gap between two songs) must not flash the
 * user's own status back in. Pure, no Vencord imports (unit-tested with Node).
 */

export interface PauseDecision {
    /** "wait": keep the lyric on screen a little longer; "restore": the pause is real, hand the status back. */
    decision: "wait" | "restore";
    /** When the pause was first noticed (0 while the track is playing). */
    since: number;
}

/**
 * Decides what to do when playback stopped at `now`. `pausedSince` is 0 on the first paused tick.
 * A grace of 0 restores immediately.
 */
export function decidePause(pausedSince: number, now: number, graceMs: number): PauseDecision {
    const since = pausedSince > 0 ? pausedSince : now;
    const grace = Number.isFinite(graceMs) && graceMs > 0 ? graceMs : 0;
    if (grace > 0 && now - since < grace) return { decision: "wait", since };
    return { decision: "restore", since };
}
