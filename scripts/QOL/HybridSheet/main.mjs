import { MODULE_ID } from "../settings.mjs";
import { HYBRID_SETTING, HybridSheetConfig } from "./config.mjs";

const LANG = "MERRITT_QOL.HybridSheet";
const MENU = "hybridSheetMenu";
const CHOICES = ["off", "always", "selectable"];

let sheets = null;

async function applyChoice() {
  const choice = game.settings.get(MODULE_ID, HYBRID_SETTING);
  if (choice === "off" && !sheets) return;
  sheets = await import("./sheet.mjs");
  sheets.useChoice(game.settings.get(MODULE_ID, HYBRID_SETTING));
}

async function onChoiceChanged() {
  await applyChoice();
  sheets?.renderOpenSheets();
}

export function registerHybridSheet() {
  game.settings.register(MODULE_ID, HYBRID_SETTING, {
    name: `${LANG}.Choice.Label`,
    hint: `${LANG}.Choice.Hint`,
    scope: "user",
    config: false,
    type: new foundry.data.fields.StringField({
      required: true, blank: false, initial: "off", choices: Object.fromEntries(CHOICES.map((key) => [key, `${LANG}.Choice.${key}`]))
    }),
    onChange: onChoiceChanged
  });
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: `${LANG}.Title`,
    label: `${LANG}.Label`,
    hint: `${LANG}.Hint`,
    icon: "fa-solid fa-pen-ruler",
    type: HybridSheetConfig,
    restricted: false
  });
  applyChoice();
}
