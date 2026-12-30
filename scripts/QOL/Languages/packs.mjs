import { MODULE_ID } from "../settings.mjs";
import { sameName } from "./data.mjs";

const SOURCE = "data";
const FOLDER = "QOLFiles";
const FILE = "languages.json";
const LANGUAGE_KEY = /^[a-z0-9][\w-]*$/i;

function isPack(pack) {
  if (typeof pack?.name !== "string" || !pack.name.trim() || !Array.isArray(pack.languages) || !pack.languages.length) return false;
  if (!pack.languages.every((language) => LANGUAGE_KEY.test(language?.key ?? "") && typeof language.name === "string" && language.name.trim())) return false;
  return [({ key }) => key, ({ name }) => name.trim().toLowerCase()].every((read) => new Set(pack.languages.map(read)).size === pack.languages.length);
}

function packsIn(data, file) {
  if (!Array.isArray(data?.packs) || !data.packs.every(isPack)) throw new Error(game.i18n.format("MERRITT_QOL.Languages.Packs.NotPacks", { file }));
  return data.packs.map(({ name, languages }) => ({
    name: name.trim(),
    languages: languages.map((language) => ({ key: language.key, name: language.name.trim() }))
  }));
}

function parsePacks(text, file) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (error) {
    console.warn(`${MODULE_ID} | ${file} is not JSON.`, error);
  }
  return packsIn(data, file);
}

async function fetchPacks(path) {
  const response = await fetch(`${foundry.utils.getRoute(path)}?${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return parsePacks(await response.text(), path);
}

async function hasPackFile() {
  const Picker = foundry.applications.apps.FilePicker.implementation;
  const { dirs } = await Picker.browse(SOURCE, "");
  if (!dirs.includes(FOLDER)) return false;
  const { files } = await Picker.browse(SOURCE, FOLDER);
  return files.includes(`${FOLDER}/${FILE}`);
}

export async function loadPacks() {
  return await hasPackFile() ? fetchPacks(`${FOLDER}/${FILE}`) : [];
}

export async function loadModulePacks() {
  const loaded = game.modules.filter((module) => module.active && typeof module.flags?.[MODULE_ID]?.languagePacks === "string").map(async (module) => {
    try {
      const packs = await fetchPacks(`modules/${module.id}/${module.flags[MODULE_ID].languagePacks}`);
      return packs.map((pack) => ({ ...pack, module: module.title }));
    } catch (error) {
      console.error(`${MODULE_ID} | The language packs of ${module.id} did not load.`, error);
      return [];
    }
  });
  return (await Promise.all(loaded)).flat();
}

async function writePacks(packs) {
  const Picker = foundry.applications.apps.FilePicker.implementation;
  const { dirs } = await Picker.browse(SOURCE, "");
  if (!dirs.includes(FOLDER)) await Picker.createDirectory(SOURCE, FOLDER);
  const file = new File([JSON.stringify({ packs }, null, 2)], FILE, { type: "application/json" });
  const result = await Picker.upload(SOURCE, FOLDER, file, {}, { notify: false });
  if (!result?.path) throw new Error(game.i18n.localize("MERRITT_QOL.Languages.Packs.NotSaved"));
}

export async function savePacks(saved) {
  const packs = await loadPacks();
  const kept = packs.filter((pack) => !saved.some(({ name }) => sameName(name, pack.name)));
  await writePacks([...kept, ...saved.map(({ name, languages }) => ({ name, languages }))]);
}

export async function deletePack(name) {
  const packs = await loadPacks();
  await writePacks(packs.filter((pack) => pack.name !== name));
}

export function downloadPack({ name, languages }) {
  const file = name.slugify({ strict: true }) || "languages";
  foundry.utils.saveDataToFile(JSON.stringify({ packs: [{ name, languages }] }, null, 2), "application/json", `${file}.json`);
}

export async function readPackFile(file) {
  return parsePacks(await foundry.utils.readTextFromFile(file), file.name);
}
