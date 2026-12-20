/*
 * SpotifyLyricsStatus — Vencord userplugin
 * Copyright (c) 2026 kutsalxenox
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Reads and writes Discord's own custom status user setting (status.customStatus).
 *
 * This is the same path Discord's "Set Custom Status" modal uses: the client stores the value in
 * its PreloadedUserSettings proto and updates presence from it, so no REST call of our own is needed.
 * Requires the UserSettingsAPI plugin (declared in the plugin's `dependencies`).
 */

import { getUserSettingLazy } from "@api/UserSettings";
import { Logger } from "@utils/Logger";

const logger = new Logger("SpotifyLyricsStatus");

export interface CustomStatusValue {
    text: string;
    /** "0" means "never expires". */
    expiresAtMs: string;
    /** "0" means "no custom emoji". */
    emojiId: string;
    /** Unicode emoji character, or "" for none. */
    emojiName: string;
    createdAtMs: string;
}

const CustomStatusSetting = getUserSettingLazy<CustomStatusValue>("status", "customStatus")!;

/** Current custom status, or null when the user has none. */
export function readCustomStatus(): CustomStatusValue | null {
    try {
        const value = CustomStatusSetting.getSetting();
        if (!value?.text) return null;

        return {
            text: value.text ?? "",
            expiresAtMs: value.expiresAtMs ?? "0",
            emojiId: value.emojiId ?? "0",
            emojiName: value.emojiName ?? "",
            createdAtMs: value.createdAtMs ?? "0",
        };
    } catch (e) {
        logger.error("Could not read the custom status setting", e);
        return null;
    }
}

/** Writes a custom status. Pass null (or an empty text) to clear it. */
export async function writeCustomStatus(value: CustomStatusValue | null): Promise<void> {
    const payload: CustomStatusValue = value?.text
        ? {
            text: value.text,
            expiresAtMs: value.expiresAtMs ?? "0",
            emojiId: value.emojiId ?? "0",
            emojiName: value.emojiName ?? "",
            createdAtMs: value.createdAtMs ?? String(Date.now()),
        }
        : { text: "", expiresAtMs: "0", emojiId: "0", emojiName: "", createdAtMs: "0" };

    await CustomStatusSetting.updateSetting(payload);
}
