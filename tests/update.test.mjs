import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";

import { compareVersions, updatePayload, updatePayloadWithNotes, verifyUpdateManifest } from "../plugin/updateCore.ts";

function makeKeys() {
    const { privateKey } = generateKeyPairSync("ed25519");
    const spki = createPublicKey(privateKey).export({ type: "spki", format: "der" });
    const publicKey = Buffer.from(spki).subarray(spki.length - 32).toString("base64");
    return { privateKey, publicKey };
}

function makeManifest(privateKey, version, contents, notes, author = "kutsalxenox", discordId = "719161044798275636") {
    const files = {};
    for (const [name, text] of Object.entries(contents)) {
        files[name] = Buffer.from(text, "utf8").toString("base64");
    }
    const payload = updatePayload(version, files);
    const signature = sign(null, Buffer.from(payload, "utf8"), privateKey).toString("base64");
    const signatureWithNotes = sign(
        null,
        Buffer.from(updatePayloadWithNotes(version, notes ?? "", files, author, discordId), "utf8"),
        privateKey
    ).toString("base64");
    return { version, author, discordId, ...(notes ? { notes } : {}), files, signature, signatureWithNotes };
}

const SAMPLE = { "index.tsx": "export default 1;", "text.ts": "export const x = 1;" };

test("accepts a correctly signed update manifest", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.0", SAMPLE);
    assert.deepEqual(verifyUpdateManifest(manifest, publicKey), { ok: true });
});

test("rejects a manifest whose file content was changed", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.0", SAMPLE);
    manifest.files["text.ts"] = Buffer.from("export const x = 2;").toString("base64");
    const verdict = verifyUpdateManifest(manifest, publicKey);
    assert.equal(verdict.ok, false);
});

test("rejects a manifest whose version was changed", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.0", SAMPLE);
    manifest.version = "9.9.9";
    assert.equal(verifyUpdateManifest(manifest, publicKey).ok, false);
});

test("rejects a manifest signed with a different key", () => {
    const { privateKey } = makeKeys();
    const { publicKey: otherPublicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.0", SAMPLE);
    assert.equal(verifyUpdateManifest(manifest, otherPublicKey).ok, false);
});

test("rejects path traversal and non-source file names", () => {
    const { privateKey, publicKey } = makeKeys();
    for (const badName of ["../evil.ts", "sub/dir.ts", "index.js", ".hidden.ts"]) {
        const manifest = makeManifest(privateKey, "1.2.0", { [badName]: "x" });
        assert.equal(verifyUpdateManifest(manifest, publicKey).ok, false, badName);
    }
});

test("rejects malformed manifests", () => {
    const { publicKey } = makeKeys();
    assert.equal(verifyUpdateManifest(null, publicKey).ok, false);
    assert.equal(verifyUpdateManifest({ version: "abc", files: {}, signature: "x" }, publicKey).ok, false);
    assert.equal(verifyUpdateManifest({ version: "1.0.0", files: {}, signature: "x" }, publicKey).ok, false);
    assert.equal(verifyUpdateManifest({ version: "1.0.0", files: SAMPLE }, publicKey).ok, false);
});

test("accepts signed release notes and rejects tampered notes", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.1", SAMPLE, "saatte bir kontrol");
    assert.deepEqual(verifyUpdateManifest(manifest, publicKey), { ok: true });

    const tampered = { ...manifest, notes: "tamamen farkli bir not" };
    const verdict = verifyUpdateManifest(tampered, publicKey);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "not imzası geçersiz");
});

test("rejects notes that are not covered by signatureWithNotes", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.2.1", SAMPLE);
    manifest.notes = "imzasiz not";
    assert.equal(verifyUpdateManifest(manifest, publicKey).ok, false);
});

test("rejects tampered author metadata", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.3.0", SAMPLE, "not");
    manifest.author = "baskasi";
    const verdict = verifyUpdateManifest(manifest, publicKey);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "not imzası geçersiz");
});

test("rejects a manifest from a different author when identity is expected", () => {
    const { privateKey, publicKey } = makeKeys();
    const manifest = makeManifest(privateKey, "1.3.0", SAMPLE, "not", "baskasi", "123456789012345678");
    assert.equal(verifyUpdateManifest(manifest, publicKey).ok, true);
    const verdict = verifyUpdateManifest(manifest, publicKey, { author: "kutsalxenox", discordId: "719161044798275636" });
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "yazar uyuşmuyor");
});

test("compareVersions orders semantic versions", () => {
    assert.equal(compareVersions("1.2.0", "1.1.0") > 0, true);
    assert.equal(compareVersions("1.1.0", "1.2.0") < 0, true);
    assert.equal(compareVersions("1.2.0", "1.2.0"), 0);
    assert.equal(compareVersions("1.10.0", "1.9.9") > 0, true);
    assert.equal(compareVersions("2.0.0", "1.99.99") > 0, true);
});
