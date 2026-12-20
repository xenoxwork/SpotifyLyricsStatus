/*
 * SpotifyLyricsStatus — remote update publisher
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Packs every plugin source file into a signed update.json (Ed25519). Upload that single file to
 * your GitHub repository (main branch) — installed plugins check
 *   https://raw.githubusercontent.com/<owner>/<repo>/<branch>/update.json
 * and refuse anything whose signature does not verify with the embedded public key.
 *
 * Usage: node tools/build-update.mjs [release notes...]
 */

import { createHash, createPrivateKey, sign } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pluginDir = join(root, "plugin");
const keyPath = process.env.SLS_AUTHOR_KEY || join(homedir(), ".spotify-lyrics-status", "author-private-key.pem");
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const indexSrc = readFileSync(join(pluginDir, "index.tsx"), "utf8");
const version = /PLUGIN_VERSION\s*=\s*"([^"]+)"/.exec(indexSrc)?.[1];
if (!version) {
    console.error("PLUGIN_VERSION bulunamadi (plugin/index.tsx)");
    process.exit(1);
}
if (!existsSync(keyPath)) {
    console.error("Ozel anahtar bulunamadi:", keyPath);
    console.error("Once: node tools/generate-author-key.mjs");
    process.exit(1);
}

const files = {};
const hashes = [];
for (const name of readdirSync(pluginDir).sort(compare)) {
    if (!/\.(ts|tsx)$/.test(name)) continue;
    const buf = readFileSync(join(pluginDir, name));
    files[name] = buf.toString("base64");
    hashes.push(`${name}:${createHash("sha256").update(buf).digest("hex")}`);
}

const payload = `SpotifyLyricsStatusUpdate|${version}|${hashes.join("\n")}`;
const privateKey = createPrivateKey(readFileSync(keyPath));
const signature = sign(null, Buffer.from(payload, "utf8"), privateKey).toString("base64");
const notes = process.argv.slice(2).join(" ").trim();

const AUTHOR = "kutsalxenox";
const DISCORD_ID = "719161044798275636";
// Second signature covers release notes + author metadata too, so update.json text cannot be tampered with.
const signatureWithNotes = sign(
    null,
    Buffer.from(`${payload}|notes:${notes}|author:${AUTHOR}|discord:${DISCORD_ID}`, "utf8"),
    privateKey
).toString("base64");

const manifest = {
    version,
    author: AUTHOR,
    discordId: DISCORD_ID,
    ...(notes ? { notes } : {}),
    files,
    signature,
    signatureWithNotes,
};
writeFileSync(join(root, "update.json"), JSON.stringify(manifest, null, 2) + "\n");

console.log(`update.json yazildi: v${version} · ${Object.keys(files).length} dosya`);
console.log("GitHub deponuza (main dali) yukleyin: raw.githubusercontent.com/<owner>/<repo>/main/update.json");
