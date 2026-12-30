import { MODULE_ID } from "../settings.mjs";

const SOURCE = "data";
const FILE = "presets.json";
const FORMAT = 1;

async function presetFile() {
  const Picker = foundry.applications.apps.FilePicker.implementation;
  const { dirs } = await Picker.browse(SOURCE, "");
  if (!dirs.includes(MODULE_ID)) {
    await Picker.createDirectory(SOURCE, MODULE_ID);
    return null;
  }
  const { files } = await Picker.browse(SOURCE, MODULE_ID);
  return files.find((file) => file.split("/").pop() === FILE) ?? null;
}

export async function loadPresets() {
  if (!await presetFile()) return [];
  const url = foundry.utils.getRoute(`${MODULE_ID}/${FILE}`);
  const response = await fetch(`${url}?${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()).presets;
}

async function writePresets(presets) {
  const Picker = foundry.applications.apps.FilePicker.implementation;
  const file = new File([JSON.stringify({ format: FORMAT, presets })], FILE, { type: "application/json" });
  const result = await Picker.upload(SOURCE, MODULE_ID, file, {}, { notify: false });
  if (!result) throw new Error(game.i18n.localize("MERRITT_QOL.Presets.NotSaved"));
}

export async function addPreset(preset) {
  const presets = await loadPresets();
  await writePresets([...presets.filter((other) => other.id !== preset.id), preset]);
}

export async function deletePreset(id) {
  const presets = await loadPresets();
  await writePresets(presets.filter((preset) => preset.id !== id));
}

export function exportPreset(preset) {
  const name = preset.name.slugify({ strict: true }) || preset.id;
  foundry.utils.saveDataToFile(JSON.stringify({ format: FORMAT, presets: [preset] }, null, 2), "application/json", `${name}.json`);
}

function isPreset(preset) {
  return typeof preset?.name === "string" && Array.isArray(preset.modules) && preset.modules.every((module) => typeof module?.id === "string")
    && Array.isArray(preset.settings) && preset.settings.every((entry) => typeof entry?.key === "string" && "value" in entry)
    && Array.isArray(preset.folders);
}

function freeName(name, names) {
  if (!names.has(name)) return name;
  let number = 2;
  while (names.has(`${name} (${number})`)) number += 1;
  return `${name} (${number})`;
}

export async function importPresets(file) {
  let data = null;
  try {
    data = JSON.parse(await foundry.utils.readTextFromFile(file));
  } catch (error) {
    console.warn(`${MODULE_ID} | ${file.name} is not JSON.`, error);
  }
  const imported = data?.format === FORMAT && Array.isArray(data.presets) ? data.presets : [];
  if (!imported.length || !imported.every(isPreset)) throw new Error(game.i18n.format("MERRITT_QOL.Presets.NotAPreset", { file: file.name }));
  const presets = await loadPresets();
  const names = new Set(presets.map((preset) => preset.name));
  for (const preset of imported) {
    preset.id = foundry.utils.randomID();
    preset.name = freeName(preset.name, names);
    names.add(preset.name);
  }
  await writePresets([...presets, ...imported]);
  return imported;
}
