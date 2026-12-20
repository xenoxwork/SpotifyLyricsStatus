/*
 * SpotifyLyricsStatus — GitHub Release publisher (works without GitHub Actions)
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Creates the GitHub Release for the current PLUGIN_VERSION (if missing) and uploads:
 *   - SpotifyLyricsStatus-vX.Y.Z.zip  (source archive, git archive)
 *   - update.json                     (signed remote-update manifest)
 * Release notes come from CHANGELOG.md.
 *
 * Token: GITHUB_TOKEN env var, or the credential stored by Git Credential Manager.
 * Usage: node tools/make-release.mjs
 */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = "xenoxwork/SpotifyLyricsStatus";

const indexSrc = readFileSync(join(root, "plugin", "index.tsx"), "utf8");
const version = /PLUGIN_VERSION\s*=\s*"([^"]+)"/.exec(indexSrc)?.[1];
if (!version) {
    console.error("PLUGIN_VERSION bulunamadi (plugin/index.tsx)");
    process.exit(1);
}
const tag = `v${version}`;

function getToken() {
    if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
    const res = spawnSync("git", ["credential", "fill"], {
        input: "protocol=https\nhost=github.com\n\n",
        encoding: "utf8",
    });
    const match = /^password=(.+)$/m.exec(res.stdout || "");
    return match ? match[1].trim() : "";
}

const token = getToken();
if (!token) {
    console.error("GitHub token bulunamadi (GITHUB_TOKEN veya git credential fill).");
    process.exit(1);
}

const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "SpotifyLyricsStatus-publisher",
    "X-GitHub-Api-Version": "2022-11-28",
};

// Release notes: the matching "## <version>" section of CHANGELOG.md
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8").split(/\r?\n/);
const heading = new RegExp(`^##\\s+${version.replaceAll(".", "\\.")}(\\s|$)`);
const start = changelog.findIndex(line => heading.test(line));
let notes = "";
if (start >= 0) {
    let i = start + 1;
    while (i < changelog.length && !/^##\s/.test(changelog[i])) notes += changelog[i++] + "\n";
}
notes = notes.trim() || `SpotifyLyricsStatus ${tag}`;

let release = null;
const existing = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { headers });
if (existing.status === 200) {
    release = await existing.json();
    console.log("release zaten var:", release.html_url);
} else {
    const created = await fetch(`https://api.github.com/repos/${repo}/releases`, {
        method: "POST",
        headers,
        body: JSON.stringify({
            tag_name: tag,
            target_commitish: "main",
            name: `SpotifyLyricsStatus ${tag}`,
            body: notes,
            draft: false,
            prerelease: false,
        }),
    });
    release = await created.json();
    if (!release.id) {
        console.error("release olusturulamadi:", JSON.stringify(release).slice(0, 300));
        process.exit(1);
    }
    console.log("release olusturuldu:", release.html_url);
}

const tmp = mkdtempSync(join(tmpdir(), "sls-release-"));
const zipPath = join(tmp, `SpotifyLyricsStatus-${tag}.zip`);
execFileSync("git", ["-C", root, "archive", "--format=zip", `--prefix=SpotifyLyricsStatus-${tag}/`, "-o", zipPath, "HEAD"]);

const assets = [
    { name: `SpotifyLyricsStatus-${tag}.zip`, path: zipPath, type: "application/zip" },
    { name: "update.json", path: join(root, "update.json"), type: "application/json" },
];

const existingNames = new Set((release.assets || []).map(a => a.name));
for (const asset of assets) {
    if (existingNames.has(asset.name)) {
        console.log("asset zaten var:", asset.name);
        continue;
    }
    const uploaded = await fetch(
        `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(asset.name)}`,
        { method: "POST", headers: { ...headers, "Content-Type": asset.type }, body: readFileSync(asset.path) }
    );
    console.log("asset:", asset.name, uploaded.status, uploaded.ok ? "" : (await uploaded.text()).slice(0, 200));
}

rmSync(tmp, { recursive: true, force: true });
console.log("Tamam:", release.html_url);
