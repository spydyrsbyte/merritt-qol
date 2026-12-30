import { MODULE_ID } from "../settings.mjs";
import { PERSONAL_SCOPES, canStore, changedSettings, currentValue, settingNote } from "../Presets/data.mjs";

export const DEFAULTS_SETTING = "playerDefaults";
const FORMAT = 1;
const KIND = "personal";
const OWN = /volume|keybindings|language|performanceMode|maxFPS|pixelRatio|mipmap|noCanvas|photosensitive|experimental|playingLocation|rtcClientSettings|favoritePaths|tourProgress/i;

export function playerDefaults() {
  return game.settings.get(MODULE_ID, DEFAULTS_SETTING)?.settings ?? [];
}

export function savePlayerDefaults(rows) {
  const settings = rows.map(({ setting, value }) => ({ key: setting.id, value }));
  return game.settings.set(MODULE_ID, DEFAULTS_SETTING, settings.length ? { settings } : null);
}

export function personalRows() {
  return changedSettings(PERSONAL_SCOPES);
}

export function playerRows() {
  const chosen = new Set(playerDefaults().map(({ key }) => key));
  return personalRows().map((row) => {
    const note = row.note ?? (OWN.test(row.setting.id) ? "own" : null);
    return { ...row, note, checked: chosen.size ? chosen.has(row.setting.id) : !note };
  });
}

export function savePersonalFile(rows, chosen) {
  const changed = new Set(rows.map(({ setting }) => setting.id));
  const unchanged = Array.from(game.settings.settings.values())
    .filter((setting) => canStore(setting, PERSONAL_SCOPES) && !changed.has(setting.id))
    .map((setting) => ({ setting, value: currentValue(setting) }))
    .filter(({ setting, value }) => !settingNote(setting, value));
  const data = { format: FORMAT, kind: KIND, settings: [...chosen, ...unchanged].map(({ setting, value }) => ({ key: setting.id, value })) };
  foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", `${game.user.name.slugify({ strict: true }) || KIND}-settings.json`);
}

export async function readPersonalFile(file) {
  let data = null;
  try {
    data = JSON.parse(await foundry.utils.readTextFromFile(file));
  } catch (error) {
    console.warn(`${MODULE_ID} | ${file.name} is not JSON.`, error);
  }
  const valid = data?.format === FORMAT && data.kind === KIND && Array.isArray(data.settings) && data.settings.every((entry) => typeof entry?.key === "string" && "value" in entry);
  if (!valid) throw new Error(game.i18n.format("MERRITT_QOL.Personal.NotAFile", { file: file.name }));
  return data;
}
