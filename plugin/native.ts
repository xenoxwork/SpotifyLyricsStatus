/*
 * SpotifyLyricsStatus — Vencord userplugin (main process side)
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Lyrics and translation requests are made here, through Electron's Node fetch, so the renderer's
 * CSP/CORS rules can never block them and we can send the User-Agent LRCLIB asks for (browsers
 * forbid setting it). All hosts are also added to Vencord's CSP allowlist as a safety net.
 */

import { CspPolicies, ConnectSrc } from "@main/csp";
import { app, IpcMainInvokeEvent } from "electron";
import { execFile } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { INTEGRITY } from "./integrity";
import { compareVersions, UpdateManifest, verifyUpdateManifest } from "./updateCore";

const LRCLIB_ORIGIN = "https://lrclib.net";
const LYRICA_ORIGIN = "https://lyrica.thororen.com";
const TRANSLATE_ORIGIN = "https://translate-pa.googleapis.com";
const TRANSLATE_GTX_ORIGIN = "https://translate.googleapis.com";
const TRANSLATE_CLIENTS5_ORIGIN = "https://clients5.google.com";
const COUNTER_ORIGIN = "https://abacus.jasoncameron.dev";
const COUNTER_NAMESPACE = "spotifylyricsstatus";
const COUNTER_KEY = /^[a-z0-9-]{1,64}$/;
/** Public web-client key the Vencord Translate plugin also uses. */
const TRANSLATE_KEY = "AIzaSyDLEeFI5OtFBwYBIoK_jj5m32rZK5CkCXA";
const USER_AGENT = "SpotifyLyricsStatus/1.7.0 (Vencord userplugin)";
const REQUEST_TIMEOUT_MS = 8000;
const UPDATE_TIMEOUT_MS = 15000;
const BUILD_TIMEOUT_MS = 300_000;
const ALLOWED_LRCLIB_PATH = /^\/api\/(?:get|search)\?[^\s]*$/;
const LANGUAGE_CODE = /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/;
const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const BRANCH_NAME = /^[A-Za-z0-9_./-]+$/;
const DIST_FILES = [
    "patcher.js", "patcher.js.LEGAL.txt", "patcher.js.map",
    "preload.js", "preload.js.map",
    "renderer.js", "renderer.js.LEGAL.txt", "renderer.js.map",
    "renderer.css", "renderer.css.map",
];

CspPolicies["lrclib.net"] = ConnectSrc;
CspPolicies["lyrica.thororen.com"] = ConnectSrc;
CspPolicies["translate-pa.googleapis.com"] = ConnectSrc;
CspPolicies["translate.googleapis.com"] = ConnectSrc;
CspPolicies["clients5.google.com"] = ConnectSrc;

export interface LyricsApiResponse {
    /** HTTP status, or -1 when the request itself failed (offline, timeout, DNS…). */
    status: number;
    body: string;
}

async function getJson(url: string): Promise<LyricsApiResponse> {
    try {
        const res = await fetch(url, {
            headers: {
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        return { status: res.status, body: await res.text() };
    } catch (e) {
        return { status: -1, body: String(e) };
    }
}

export async function fetchLrclib(_event: IpcMainInvokeEvent, path: string): Promise<LyricsApiResponse> {
    if (typeof path !== "string" || path.length > 2000 || !ALLOWED_LRCLIB_PATH.test(path)) {
        throw new Error("Invalid LRCLIB request path");
    }

    return getJson(LRCLIB_ORIGIN + path);
}

export async function fetchLyrica(_event: IpcMainInvokeEvent, artist: string, song: string): Promise<LyricsApiResponse> {
    if (
        typeof artist !== "string" || typeof song !== "string" ||
        !artist.trim() || !song.trim() ||
        artist.length > 300 || song.length > 300
    ) {
        throw new Error("Invalid Lyrica request");
    }

    const params = new URLSearchParams({ artist, song, timestamps: "true" });
    return getJson(`${LYRICA_ORIGIN}/lyrics/?${params}`);
}

async function translateWithPaApi(text: string, targetLang: string): Promise<string | null> {
    const params = new URLSearchParams({
        "params.client": "gtx",
        "dataTypes": "TRANSLATION",
        "key": TRANSLATE_KEY,
        "query.sourceLanguage": "auto",
        "query.targetLanguage": targetLang,
        "query.text": text,
    });
    const res = await getJson(`${TRANSLATE_ORIGIN}/v1/translate?${params}`);
    if (res.status !== 200) return null;
    try {
        const data = JSON.parse(res.body);
        return typeof data?.translation === "string" && data.translation.trim() ? data.translation : null;
    } catch {
        return null;
    }
}

/** Classic gtx endpoint (no key): [[["translated","source",…],…], …]. */
async function translateWithGtx(text: string, targetLang: string): Promise<string | null> {
    const params = new URLSearchParams({ client: "gtx", sl: "auto", tl: targetLang, dt: "t", q: text });
    const res = await getJson(`${TRANSLATE_GTX_ORIGIN}/translate_a/single?${params}`);
    if (res.status !== 200) return null;
    try {
        const data = JSON.parse(res.body);
        if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
        const out = data[0]
            .map((part: any) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
            .join("");
        return out.trim() ? out : null;
    } catch {
        return null;
    }
}

/** Chrome's dictionary endpoint: [["translated","detected"]] for one sentence. */
async function translateWithClients5(text: string, targetLang: string): Promise<string | null> {
    const params = new URLSearchParams({ client: "dict-chrome-ex", sl: "auto", tl: targetLang, q: text });
    const res = await getJson(`${TRANSLATE_CLIENTS5_ORIGIN}/translate_a/t?${params}`);
    if (res.status !== 200) return null;
    try {
        const data = JSON.parse(res.body);
        if (Array.isArray(data) && Array.isArray(data[0]) && typeof data[0][0] === "string") return data[0][0];
        if (typeof data === "string") return data;
        return null;
    } catch {
        return null;
    }
}

/**
 * Translates one line. Three Google endpoints are tried in order (the keyed web API first, then the
 * keyless gtx and dictionary endpoints), so a revoked key or a blocked host never leaves the line
 * untranslated. Always answers in the { translation } JSON shape the renderer parses.
 */
export async function translateLine(_event: IpcMainInvokeEvent, text: string, targetLang: string): Promise<LyricsApiResponse> {
    if (typeof text !== "string" || !text.trim() || text.length > 500) {
        throw new Error("Invalid translation text");
    }
    if (typeof targetLang !== "string" || !LANGUAGE_CODE.test(targetLang)) {
        throw new Error("Invalid target language");
    }

    const attempts = [translateWithPaApi, translateWithGtx, translateWithClients5];
    let lastError: LyricsApiResponse = { status: -1, body: "no translation endpoint answered" };
    for (const attempt of attempts) {
        try {
            const translation = await attempt(text, targetLang);
            if (translation) return { status: 200, body: JSON.stringify({ translation }) };
        } catch (e) {
            lastError = { status: -1, body: String(e) };
        }
    }
    return lastError;
}

/* ------------------------------------------------------------------ remote updates */

export interface UpdateCheckResult {
    status: "ok" | "error";
    currentVersion: string;
    latestVersion?: string;
    available?: boolean;
    notes?: string;
    error?: string;
}

export interface UpdateApplyResult {
    ok: boolean;
    message: string;
}

interface InstallInfo {
    vencordDir?: string;
}

function getVencordDataDir(): string {
    return join(process.env.APPDATA ?? "", "Vencord");
}

function getInstallInfo(): InstallInfo | null {
    try {
        const file = join(getVencordDataDir(), "spotifyLyricsStatus-install.json");
        if (!existsSync(file)) return null;
        return JSON.parse(readFileSync(file, "utf8"));
    } catch {
        return null;
    }
}

/** Only ever run pnpm inside a real Vencord checkout, never in whatever folder the json points at. */
function isVencordCheckout(dir: string): boolean {
    try {
        const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
        return pkg?.name === "vencord" && existsSync(join(dir, "scripts", "build", "build.mjs"));
    } catch {
        return false;
    }
}

function updateUrl(repo: string, branch: string): string {
    if (typeof repo !== "string" || !REPO_NAME.test(repo) || repo.includes("..") || repo.startsWith(".") || repo.endsWith(".")) {
        throw new Error("Geçersiz depo adı (owner/repo olmalı)");
    }
    if (typeof branch !== "string" || !BRANCH_NAME.test(branch) || branch.includes("..") || branch.startsWith("/") || branch.endsWith("/")) {
        throw new Error("Geçersiz dal adı");
    }
    return `https://raw.githubusercontent.com/${repo}/${branch}/update.json`;
}

async function downloadUpdateManifest(repo: string, branch: string): Promise<UpdateManifest> {
    const res = await fetch(updateUrl(repo, branch), {
        headers: {
            "Accept": "application/json",
            "Cache-Control": "no-cache",
            "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(UPDATE_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    return JSON.parse(await res.text());
}

export async function checkForUpdate(
    _event: IpcMainInvokeEvent,
    repo: string,
    branch: string
): Promise<UpdateCheckResult> {
    // The trusted version and public key come from the embedded signed manifest — never from the renderer.
    const currentVersion = INTEGRITY.version;
    try {
        const manifest = await downloadUpdateManifest(repo, branch);
        const verdict = verifyUpdateManifest(manifest, INTEGRITY.publicKey, { author: INTEGRITY.author, discordId: INTEGRITY.discordId });
        if (!verdict.ok) {
            return { status: "error", currentVersion, error: `İmza doğrulanamadı: ${verdict.reason}` };
        }

        return {
            status: "ok",
            currentVersion,
            latestVersion: manifest.version,
            available: compareVersions(manifest.version, currentVersion) > 0,
            notes: manifest.notes,
        };
    } catch (e) {
        return { status: "error", currentVersion, error: String(e) };
    }
}

function runCommand(cwd: string, command: string, args: string[], timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
        execFile(command, args, { cwd, shell: true, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (error, _stdout, stderr) => {
            if (error) reject(new Error(`${command} ${args.join(" ")} başarısız: ${String(stderr || error.message).slice(-500)}`));
            else resolve();
        });
    });
}

export async function applyUpdate(
    _event: IpcMainInvokeEvent,
    repo: string,
    branch: string
): Promise<UpdateApplyResult> {
    const currentVersion = INTEGRITY.version;
    try {
        const manifest = await downloadUpdateManifest(repo, branch);
        const verdict = verifyUpdateManifest(manifest, INTEGRITY.publicKey, { author: INTEGRITY.author, discordId: INTEGRITY.discordId });
        if (!verdict.ok) return { ok: false, message: `Güncelleme reddedildi: ${verdict.reason}` };
        if (compareVersions(manifest.version, currentVersion) <= 0) {
            return { ok: false, message: `Zaten güncel (v${currentVersion})` };
        }

        const vencordDir = getInstallInfo()?.vencordDir;
        if (!vencordDir || !isVencordCheckout(vencordDir)) {
            return { ok: false, message: "Vencord kaynak klasörü bulunamadı. install.ps1'i bir kez çalıştırıp tekrar dene." };
        }

        const pluginDir = join(vencordDir, "src", "userplugins", "spotifyLyricsStatus.desktop");
        mkdirSync(pluginDir, { recursive: true });

        // Remember the current files so a failed build can be rolled back.
        const previousFiles: Record<string, Buffer | null> = {};
        for (const name of Object.keys(manifest.files)) {
            const target = join(pluginDir, name);
            previousFiles[name] = existsSync(target) ? readFileSync(target) : null;
        }

        // Files that existed in the plugin folder but are not part of the new manifest (removed sources).
        const removedFiles: Record<string, Buffer> = {};
        for (const name of readdirSync(pluginDir)) {
            if (!/\.(ts|tsx)$/.test(name) || name in manifest.files) continue;
            try {
                removedFiles[name] = readFileSync(join(pluginDir, name));
                rmSync(join(pluginDir, name), { force: true });
            } catch { /* ignore */ }
        }

        try {
            for (const [name, base64] of Object.entries(manifest.files)) {
                writeFileSync(join(pluginDir, name), Buffer.from(base64, "base64"));
            }

            if (!existsSync(join(vencordDir, "node_modules"))) {
                await runCommand(vencordDir, "pnpm", ["install", "--frozen-lockfile"], BUILD_TIMEOUT_MS);
            }
            await runCommand(vencordDir, "pnpm", ["test:ts"], BUILD_TIMEOUT_MS);
            await runCommand(vencordDir, "pnpm", ["buildStandalone"], BUILD_TIMEOUT_MS);
        } catch (buildError) {
            for (const [name, content] of Object.entries(previousFiles)) {
                const target = join(pluginDir, name);
                try {
                    if (content === null) rmSync(target, { force: true });
                    else writeFileSync(target, content);
                } catch { /* best-effort rollback */ }
            }
            for (const [name, content] of Object.entries(removedFiles)) {
                try { writeFileSync(join(pluginDir, name), content); } catch { /* best-effort rollback */ }
            }
            return { ok: false, message: `Derleme başarısız, eski sürüme dönüldü: ${String(buildError).slice(0, 300)}` };
        }

        // Fail closed: never install a build that does not actually contain the plugin.
        try {
            const renderer = readFileSync(join(vencordDir, "dist", "renderer.js"), "utf8");
            const patcher = readFileSync(join(vencordDir, "dist", "patcher.js"), "utf8");
            if (!renderer.includes("SpotifyLyricsStatus") || !patcher.includes("SpotifyLyricsStatus")) {
                throw new Error("derleme çıktısında plugin bulunamadı");
            }
        } catch (verifyError) {
            return { ok: false, message: `Güncelleme doğrulanamadı: ${String(verifyError).slice(0, 200)}` };
        }

        const installedDist = join(getVencordDataDir(), "dist");
        if (existsSync(installedDist)) {
            cpSync(installedDist, join(getVencordDataDir(), `dist-backup-update-${Date.now()}`), { recursive: true });
        }
        for (const file of DIST_FILES) {
            const source = join(vencordDir, "dist", file);
            if (existsSync(source)) copyFileSync(source, join(installedDist, file));
        }

        return { ok: true, message: `v${manifest.version} kuruldu — Discord'u yeniden başlat` };
    } catch (e) {
        return { ok: false, message: String(e) };
    }
}

export function relaunchDiscord() {
    app.relaunch();
    app.exit(0);
}

/* ------------------------------------------------------------------ anonymous active-user counter */

/**
 * Increments one hourly bucket on the public counter service (abacus.jasoncameron.dev).
 * No identifiers are sent — just "one plugin instance was active in this UTC hour".
 */
export async function pingCounter(_event: IpcMainInvokeEvent, key: string): Promise<boolean> {
    if (typeof key !== "string" || !COUNTER_KEY.test(key)) {
        throw new Error("Invalid counter key");
    }

    try {
        const res = await fetch(`${COUNTER_ORIGIN}/hit/${COUNTER_NAMESPACE}/${key}`, {
            headers: {
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        return res.ok;
    } catch {
        return false;
    }
}
