import { MODULE_ID } from "../settings.mjs";
import { DISABLED_FEATURES, FEATURES } from "../Features/list.mjs";
import { featureName } from "../Features/config.mjs";
import { COMPENDIUMS, MODULES, PENDING_SETTING, backupPreset, canStore, currentValue, sameValue, settingDocument, toStored } from "./data.mjs";
import { addPreset } from "./storage.mjs";

const OWN_FEATURE = "Presets";

function requiredModules() {
  return [game.world, game.system].flatMap((source) => Array.from(source.relationships?.requires ?? [], ({ id }) => id));
}

function featureChanges(preset) {
  const now = game.settings.get(MODULE_ID, DISABLED_FEATURES);
  const stored = preset.settings.find(({ key }) => key === `${MODULE_ID}.${DISABLED_FEATURES}`)?.value;
  const disabled = (Array.isArray(stored) ? stored : now).filter((id) => id !== OWN_FEATURE);
  const names = (from, to) => FEATURES.filter(({ id }) => from.includes(id) && !to.includes(id) && id !== OWN_FEATURE).map(({ id }) => featureName(id));
  return { disabled, featuresOn: names(now, disabled), featuresOff: names(disabled, now) };
}

export function moduleChanges(preset) {
  const wanted = new Set([MODULE_ID, ...requiredModules(), ...preset.modules.map(({ id }) => id)]);
  const title = ({ title: name }) => name;
  return {
    ...featureChanges(preset),
    wanted,
    on: game.modules.filter((module) => wanted.has(module.id) && !module.active).map(title),
    off: game.modules.filter((module) => !wanted.has(module.id) && module.active).map(title),
    missing: preset.modules.filter(({ id }) => !game.modules.has(id)).map(({ id, title: name }) => name || id)
  };
}

function reloadWorld() {
  game.socket.emit("reload");
  foundry.utils.debouncedReload();
}

export async function applyModules(preset, { wanted, disabled }) {
  await addPreset(backupPreset(preset));
  await game.settings.set(MODULE_ID, PENDING_SETTING, { preset: preset.id, user: game.user.id });
  await game.settings.set(MODULE_ID, DISABLED_FEATURES, disabled);
  await game.settings.set("core", MODULES.split(".")[1], Object.fromEntries(game.modules.map((module) => [module.id, wanted.has(module.id)])));
  reloadWorld();
}

export function settingChanges(preset, scopes) {
  const changes = { rows: [], same: 0, missing: [], invalid: [] };
  for (const { key, value, note } of preset.settings) {
    const setting = game.settings.settings.get(key);
    if (!setting || !canStore(setting, scopes)) {
      changes.missing.push(key);
      continue;
    }
    try {
      toStored(setting, value);
    } catch (error) {
      console.warn(`${MODULE_ID} | Preset value of ${key} is not valid.`, error);
      changes.invalid.push(key);
      continue;
    }
    const current = currentValue(setting);
    if (sameValue(setting, current, value)) changes.same += 1;
    else changes.rows.push({ setting, value, initial: current, note: note === "document" && preset.world?.id === game.world.id ? null : note });
  }
  return changes;
}

async function matchFolders(stored) {
  const matched = new Map([[null, null]]);
  let waiting = stored.map((folder) => ({ ...folder, folder: stored.some(({ id }) => id === folder.folder) ? folder.folder : null }));
  while (waiting.length) {
    const ready = waiting.filter(({ folder }) => matched.has(folder));
    if (!ready.length) break;
    for (const { id, name, folder, color, sorting, sort } of ready) {
      const parent = matched.get(folder);
      const existing = game.folders.find((other) => other.type === "Compendium" && other.name === name && other._source.folder === parent);
      const target = existing ?? await Folder.implementation.create({ type: "Compendium", name, folder: parent, color, sorting, sort });
      matched.set(id, target.id);
    }
    waiting = waiting.filter((folder) => !ready.includes(folder));
  }
  return matched;
}

async function compendiumValue(preset, setting, value) {
  const folders = await matchFolders(preset.folders);
  const packs = Object.entries(value).map(([pack, config]) => [pack, "folder" in config ? { ...config, folder: folders.get(config.folder) ?? null } : config]);
  return { ...currentValue(setting), ...Object.fromEntries(packs) };
}

export async function applySettings(preset, chosen, backup) {
  if (backup) await addPreset(backupPreset(preset));
  const pending = game.settings.settings.get(`${MODULE_ID}.${PENDING_SETTING}`);
  const values = [{ setting: pending, value: null }];
  for (const { setting, value } of chosen) {
    values.push({ setting, value: setting.id === COMPENDIUMS ? await compendiumValue(preset, setting, value) : value });
  }
  await storeSettings(values);
  reloadWorld();
}

export async function storeSettings(values) {
  const updates = [];
  const creates = [];
  const local = [];
  for (const { setting, value } of values) {
    const stored = toStored(setting, value);
    if (setting.scope === "client") {
      local.push([setting.id, stored]);
      continue;
    }
    const document = settingDocument(setting);
    if (document) updates.push({ _id: document.id, value: stored });
    else creates.push({ key: setting.id, user: setting.scope === "user" ? game.user.id : null, value: stored });
  }
  for (const [id, stored] of local) game.settings.storage.get("client").setItem(id, stored);
  const Setting = foundry.utils.getDocumentClass("Setting");
  await Promise.all([
    updates.length ? Setting.updateDocuments(updates) : null,
    creates.length ? Setting.createDocuments(creates) : null
  ]);
}

export function clearPending() {
  return game.settings.set(MODULE_ID, PENDING_SETTING, null);
}
