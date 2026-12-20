/*
 * SpotifyLyricsStatus — author key generator
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Creates the Ed25519 private key used by tools/sign-integrity.mjs.
 * The key lives OUTSIDE the project folder (~/.spotify-lyrics-status/) so it never ends up in a zip.
 * Run: node tools/generate-author-key.mjs [--force]
 */

import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const dir = join(homedir(), ".spotify-lyrics-status");
const keyPath = join(dir, "author-private-key.pem");

if (existsSync(keyPath) && !process.argv.includes("--force")) {
    console.log("Anahtar zaten var:", keyPath);
    console.log("Yenisini uretmek icin --force kullan (eski imzalar gecersiz olur).");
    process.exit(0);
}

mkdirSync(dir, { recursive: true });
const { privateKey } = generateKeyPairSync("ed25519");
writeFileSync(keyPath, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });

console.log("Ed25519 ozel anahtar olusturuldu:", keyPath);
console.log("Bu dosyayi KIMSEYLE paylasma; proje klasorunun disinda yedekle.");
