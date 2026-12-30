import { MODULE_ID } from "../settings.mjs";
import { LANGUAGES_MENU, LANGUAGES_SETTING, applyLanguages, removedLanguages, storedLanguages } from "./data.mjs";
import { resolveRemovedLanguages } from "./known.mjs";
import { LanguageConfig } from "./config.mjs";

export function registerLanguages() {
  game.settings.register(MODULE_ID, LANGUAGES_SETTING, {
    scope: "world",
    config: false,
    type: new foundry.data.fields.ObjectField({ required: false, nullable: true, initial: null })
  });
  game.settings.registerMenu(MODULE_ID, LANGUAGES_MENU, {
    name: "MERRITT_QOL.Languages.Title",
    label: "MERRITT_QOL.Languages.Label",
    hint: "MERRITT_QOL.Languages.Hint",
    icon: "fa-solid fa-language",
    type: LanguageConfig,
    restricted: true
  });
  const stored = storedLanguages();
  applyLanguages(stored);
  resolveRemovedLanguages(removedLanguages(stored));
}
