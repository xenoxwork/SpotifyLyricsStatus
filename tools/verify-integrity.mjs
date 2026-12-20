/*
 * SpotifyLyricsStatus — authorship manifest verifier
 * Copyright (c) 2026 kutsalxenox · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Checks that plugin/ still matches the signed manifest and that the Ed25519 signature is valid.
 * Run: node tools/verify-integrity.mjs   (exit code 0 = authentic, 1 = tampered)
 */

import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pluginDir = join(root, "plugin");
const manifestPath = join(root, "integrity.json");

if (!existsSync(manifestPath)) {
    console.error("integrity.json bulunamadi.");
    process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Rebuild the Ed25519 SPKI public key from the raw 32-byte key in the manifest.
const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
const publicKey = createPublicKey({
    key: Buffer.concat([spkiPrefix, Buffer.from(manifest.publicKey, "base64")]),
    format: "der",
    type: "spki",
});

const payload = `SpotifyLyricsStatus|${manifest.author}|${manifest.discordId}|${manifest.version}|` +
    Object.keys(manifest.files).sort(compare).map(name => `${name}:${manifest.files[name]}`).join("\n");

const signatureOk = verify(null, Buffer.from(payload, "utf8"), publicKey, Buffer.from(manifest.signature, "base64"));

let filesOk = true;
for (const [name, expected] of Object.entries(manifest.files)) {
    const filePath = join(pluginDir, name);
    if (!existsSync(filePath)) {
        console.log("EKSIK DOSYA:", name);
        filesOk = false;
        continue;
    }
    const actual = createHash("sha256").update(readFileSync(filePath)).digest("hex");
    if (actual !== expected) {
        console.log("DEGISTIRILMIS:", name);
        filesOk = false;
    }
}

if (signatureOk && filesOk) {
    console.log(`OK — ${manifest.author} (Discord ${manifest.discordId}) tarafindan imzalanmis v${manifest.version}`);
    console.log(`Ed25519 imza gecerli, ${Object.keys(manifest.files).length} dosyanin SHA-256'si eslesiyor.`);
    process.exit(0);
}

console.log("DOGRULAMA BASARISIZ — imza:", signatureOk ? "gecerli" : "GECERSIZ", "· dosyalar:", filesOk ? "tam" : "DEGISTIRILMIS");
process.exit(1);
