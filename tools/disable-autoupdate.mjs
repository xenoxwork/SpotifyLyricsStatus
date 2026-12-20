/*
 * Disables Vencord's auto-updater in %APPDATA%\Vencord\settings\settings.json.
 * Vencord's updater replaces the whole dist/ folder with the official build, which would silently
 * remove the SpotifyLyricsStatus userplugin — so custom builds should keep auto-update off.
 * Run with: node tools/disable-autoupdate.mjs [--dry-run]
 */

import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dryRun = process.argv.includes("--dry-run");
const appData = process.env.APPDATA;
if (!appData) {
    console.error("APPDATA is not set; run this on Windows.");
    process.exit(1);
}

const file = join(appData, "Vencord", "settings", "settings.json");
if (!existsSync(file)) {
    console.error("Vencord settings.json not found at", file);
    process.exit(1);
}

const raw = readFileSync(file, "utf8");
if (!/"autoUpdate":\s*true/.test(raw)) {
    console.log("autoUpdate is already disabled (or not present).");
    process.exit(0);
}

if (dryRun) {
    console.log("[dry-run] autoUpdate would be set to false in", file);
    process.exit(0);
}

const backup = file + ".bak-autoupdate";
if (!existsSync(backup)) copyFileSync(file, backup);

const next = raw.replace(/"autoUpdate":\s*true/, '"autoUpdate": false');
JSON.parse(next); // fail closed: never write a broken settings file
writeFileSync(file, next, "utf8");
console.log("autoUpdate disabled in", file);
