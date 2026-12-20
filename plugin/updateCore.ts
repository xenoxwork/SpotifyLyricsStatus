/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Remote update manifest verification. Node-only module: imported by native.ts (Electron main
 * process) and by the Node tests — never by renderer code.
 *
 * An update.json is accepted ONLY if its Ed25519 signature verifies against the author's public
 * key embedded in integrity.ts. Without the private key (which never leaves the author's PC)
 * nobody can publish a valid update — not even someone who takes over the GitHub repository.
 */

import { createHash, createPublicKey, verify } from "node:crypto";

export interface UpdateManifest {
    version: string;
    notes?: string;
    /** file name -> base64 content */
    files: Record<string, string>;
    /** base64 Ed25519 signature over updatePayload(version, files) */
    signature: string;
}

const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const VERSION = /^\d+\.\d+\.\d+$/;

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function sha256Hex(data: Buffer | string): string {
    return createHash("sha256").update(data).digest("hex");
}

/** Canonical string the author signs: version + sha256 of every file. Must match tools/build-update.mjs. */
export function updatePayload(version: string, files: Record<string, string>): string {
    const lines = Object.keys(files)
        .sort(byCodeUnit)
        .map(name => `${name}:${sha256Hex(Buffer.from(files[name], "base64"))}`);
    return `SpotifyLyricsStatusUpdate|${version}|${lines.join("\n")}`;
}

export function verifyUpdateManifest(manifest: UpdateManifest, publicKeyBase64: string): { ok: boolean; reason?: string; } {
    if (!manifest || typeof manifest !== "object") return { ok: false, reason: "manifest yok" };
    if (typeof manifest.version !== "string" || !VERSION.test(manifest.version)) return { ok: false, reason: "sürüm biçimi geçersiz" };
    if (typeof manifest.signature !== "string" || !manifest.signature) return { ok: false, reason: "imza yok" };
    if (!manifest.files || typeof manifest.files !== "object") return { ok: false, reason: "dosya listesi yok" };

    const names = Object.keys(manifest.files);
    if (names.length === 0) return { ok: false, reason: "dosya listesi boş" };

    for (const name of names) {
        if (!FILE_NAME.test(name) || !/\.(ts|tsx)$/.test(name)) return { ok: false, reason: `geçersiz dosya adı: ${name}` };
        if (typeof manifest.files[name] !== "string") return { ok: false, reason: `geçersiz içerik: ${name}` };
    }

    try {
        const key = createPublicKey({
            key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyBase64, "base64")]),
            format: "der",
            type: "spki",
        });
        const payload = Buffer.from(updatePayload(manifest.version, manifest.files), "utf8");
        const ok = verify(null, payload, key, Buffer.from(manifest.signature, "base64"));
        return ok ? { ok: true } : { ok: false, reason: "imza geçersiz" };
    } catch (e) {
        return { ok: false, reason: String(e) };
    }
}

/** Returns > 0 when version a is newer than version b. */
export function compareVersions(a: string, b: string): number {
    const pa = a.split(".").map(n => parseInt(n, 10) || 0);
    const pb = b.split(".").map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}
