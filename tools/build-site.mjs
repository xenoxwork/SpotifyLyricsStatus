/*
 * SpotifyLyricsStatus — GitHub Pages site builder
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Copies the preview image into docs/ and stamps the signed manifest fingerprint into the site,
 * so the fingerprint shown on the website always matches the plugin settings.
 * Run after tools/sign-integrity.mjs: node tools/build-site.mjs
 */

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = join(root, "docs");
const integrity = JSON.parse(readFileSync(join(root, "integrity.json"), "utf8"));
const fingerprint = integrity.fingerprint;

if (!fingerprint) {
    console.error("integrity.json icinde fingerprint yok. Once: node tools/sign-integrity.mjs");
    process.exit(1);
}

const preview = join(root, "assets", "preview.png");
if (existsSync(preview)) {
    copyFileSync(preview, join(docsDir, "preview.png"));
    console.log("docs/preview.png guncellendi");
}

for (const file of ["app.js", "index.html"]) {
    const path = join(docsDir, file);
    if (!existsSync(path)) continue;
    const source = readFileSync(path, "utf8");
    const updated = source.replaceAll("INTEGRITY_FINGERPRINT", fingerprint);
    if (updated !== source) writeFileSync(path, updated);
}

console.log(`Site hazir: docs/ · Ed25519 parmak izi: ${fingerprint}`);
console.log("GitHub Pages: Settings -> Pages -> Source: main /docs");
