import { MODULE_ID } from "../settings.mjs";

export const PENDING_SETTING = "pendingPreset";
export const COMPENDIUMS = "core.compendiumConfiguration";
export const MODULES = "core.moduleConfiguration";
export const JOINED_SETTING = "joinedWorld";
export const SETUP_SCOPES = ["world", "user"];
export const PERSONAL_SCOPES = ["client", "user"];
const NEVER = new Set([MODULES, "core.time", "core.adventureImports", `${MODULE_ID}.${PENDING_SETTING}`, `${MODULE_ID}.${JOINED_SETTING}`]);
const INTERNAL = /migrat|Version$|(^|[-_.])version$/i;
const SECRET = /rtcWorldSettings|password|secret|credential|api[-_]?key/i;
const DOCUMENT_ID = /(?<![A-Za-z0-9])[A-Za-z0-9]{16}(?![A-Za-z0-9])/g;

export function canStore(setting, scopes = SETUP_SCOPES) {
  return scopes.includes(setting.scope) && !NEVER.has(setting.id);
}

function settingUser(setting) {
  return setting.scope === "user" ? game.user.id : null;
}

export function settingDocument(setting) {
  return game.settings.storage.get("world").getSetting(setting.id, settingUser(setting)) ?? null;
}

function savedValue(setting) {
  const stored = setting.scope === "client" ? game.settings.storage.get("client").getItem(setting.id) : settingDocument(setting)?._source.value;
  if (stored === null || stored === undefined) return undefined;
  try {
    return JSON.parse(stored);
  } catch {
    return stored;
  }
}

export function toStored(setting, value) {
  const { type } = setting;
  let cleaned = value;
  if (type instanceof foundry.data.fields.DataField) {
    cleaned = type.clean(foundry.utils.deepClone(value));
    type.validate(cleaned, { fallback: false, strict: true });
  } else if (typeof type === "function" && foundry.utils.isSubclass(type, foundry.abstract.DataModel)) {
    cleaned = type.fromSource(foundry.utils.deepClone(value) || {}, { strict: true });
  }
  return JSON.stringify(cleaned ?? null);
}

function comparable(setting, value) {
  try {
    return JSON.parse(toStored(setting, value));
  } catch {
    return JSON.parse(JSON.stringify(value ?? null));
  }
}

export function defaultValue(setting) {
  return comparable(setting, setting.default);
}

export function currentValue(setting) {
  const saved = savedValue(setting);
  return saved === undefined ? defaultValue(setting) : comparable(setting, saved);
}

export function sameValue(setting, first, second) {
  return foundry.utils.equals(comparable(setting, first), comparable(setting, second));
}

function namesDocument(value) {
  const ids = JSON.stringify(value).match(DOCUMENT_ID) ?? [];
  return ids.some((id) => game.collections.some((collection) => collection.has(id)));
}

export function settingNote(setting, value) {
  if (SECRET.test(setting.id)) return "secret";
  if (!setting.config && INTERNAL.test(setting.key)) return "internal";
  return setting.id !== COMPENDIUMS && namesDocument(value) ? "document" : null;
}

export function changedSettings(scopes = SETUP_SCOPES) {
  const changed = [];
  for (const setting of game.settings.settings.values()) {
    if (!canStore(setting, scopes) || savedValue(setting) === undefined) continue;
    const value = currentValue(setting);
    const initial = defaultValue(setting);
    if (!foundry.utils.equals(value, initial)) changed.push({ setting, value, initial, note: settingNote(setting, value) });
  }
  return changed;
}

function compendiumFolders() {
  return game.folders.filter((folder) => folder.type === "Compendium").map(({ _source }) => ({
    id: _source._id, name: _source.name, folder: _source.folder, color: _source.color, sorting: _source.sorting, sort: _source.sort
  }));
}

function storedValue(setting, value) {
  if (setting.id !== COMPENDIUMS) return value;
  return Object.fromEntries(Object.entries(value).filter(([pack]) => !pack.startsWith("world.")));
}

export function createPreset({ id = foundry.utils.randomID(), name, entries }) {
  return {
    id,
    name,
    created: Date.now(),
    world: { id: game.world.id, title: game.world.title },
    system: game.system.id,
    modules: game.modules.filter((module) => module.active).map(({ id: moduleId, title }) => ({ id: moduleId, title })),
    settings: entries.map(({ setting, value, note }) => ({ key: setting.id, value: storedValue(setting, value), note: note ?? null })),
    folders: entries.some(({ setting }) => setting.id === COMPENDIUMS) ? compendiumFolders() : []
  };
}

export function backupPreset(preset) {
  const entries = changedSettings().filter(({ note }) => note !== "internal" && note !== "secret");
  const known = new Set(entries.map(({ setting }) => setting.id));
  for (const { key } of preset.settings) {
    const setting = game.settings.settings.get(key);
    if (setting && canStore(setting) && !known.has(key)) entries.push({ setting, value: currentValue(setting), note: null });
  }
  const name = game.i18n.format("MERRITT_QOL.Presets.BackupName", { world: game.world.title, preset: preset.name, date: new Date().toLocaleString(game.i18n.lang) });
  return createPreset({ name, entries });
}
