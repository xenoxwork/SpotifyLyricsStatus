/*
 * SpotifyLyricsStatus — GitHub Pages site builder
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Copies the preview image into docs/ and stamps the signed manifest fingerprint into the site,
 * so the fingerprint shown on the website always matches the plugin settings.
 * Run after tools/sign-integrity.mjs: node tools/build-site.mjs
 */

import { createHash } from "node:crypto";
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

// app.js: var FINGERPRINT = "<old or placeholder>";
const appPath = join(docsDir, "app.js");
if (existsSync(appPath)) {
    const source = readFileSync(appPath, "utf8");
    const updated = source.replace(/var FINGERPRINT = "[^"]*";/, `var FINGERPRINT = "${fingerprint}";`);
    if (updated !== source) writeFileSync(appPath, updated);
}

// Content hash of a file, so the page can bust the 10-minute GitHub Pages cache after every deploy.
const hashOf = (file) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 8);

// index.html: the three fingerprint slots (placeholder or previous value) + ?v=<hash> on app.js / style.css
const htmlPath = join(docsDir, "index.html");
if (existsSync(htmlPath)) {
    let html = readFileSync(htmlPath, "utf8");
    for (const id of ["stat-fp", "fp-inline", "fp-footer"]) {
        html = html.replace(new RegExp(`(id="${id}">)[^<]*(<)`), `$1${fingerprint}$2`);
    }
    html = html.replaceAll("INTEGRITY_FINGERPRINT", fingerprint);

    const cssPath = join(docsDir, "style.css");
    if (existsSync(cssPath)) {
        html = html.replace(/href="style\.css(?:\?v=[0-9a-f]+)?"/, `href="style.css?v=${hashOf(cssPath)}"`);
    }
    if (existsSync(appPath)) {
        html = html.replace(/src="app\.js(?:\?v=[0-9a-f]+)?"/, `src="app.js?v=${hashOf(appPath)}"`);
    }
    writeFileSync(htmlPath, html);
}

console.log(`Site hazir: docs/ · Ed25519 parmak izi: ${fingerprint}`);
console.log("GitHub Pages: Settings -> Pages -> Source: main /docs");
