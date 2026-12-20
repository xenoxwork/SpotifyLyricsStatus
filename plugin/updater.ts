/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Renderer-side wrapper around the native remote updater. The version and public key always come
 * from the embedded, signed authorship manifest (integrity.ts) — never from user input.
 */

import { PluginNative } from "@utils/types";

import { INTEGRITY } from "./integrity";

const Native = VencordNative.pluginHelpers.SpotifyLyricsStatus as PluginNative<typeof import("./native")>;

export interface UpdateCheck {
    status: "ok" | "error";
    currentVersion: string;
    latestVersion?: string;
    available?: boolean;
    notes?: string;
    error?: string;
}

export async function checkForUpdate(repo: string, branch: string): Promise<UpdateCheck> {
    try {
        // The native side uses the embedded signed manifest (version + public key) on its own;
        // nothing security-relevant is accepted from the renderer.
        return await Native.checkForUpdate(repo, branch);
    } catch (e) {
        return { status: "error", currentVersion: INTEGRITY.version, error: String(e) };
    }
}

export async function applyUpdate(repo: string, branch: string): Promise<{ ok: boolean; message: string; }> {
    try {
        return await Native.applyUpdate(repo, branch);
    } catch (e) {
        return { ok: false, message: String(e) };
    }
}

export function relaunchDiscord() {
    try {
        void Native.relaunchDiscord();
    } catch { /* ignore */ }
}
