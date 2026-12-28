import { MODULE_ID } from "../settings.mjs";
import { ARCHETYPE_TYPE, createArchetypeData } from "./data.mjs";
import { registerArchetypeEffects } from "./apply.mjs";
import { registerArchetypeListing } from "./listing.mjs";
import { collectArchetypeTabs } from "./registry.mjs";
import { createArchetypeSheet } from "./sheet.mjs";

export function registerArchetypes() {
  CONFIG.Item.dataModels[ARCHETYPE_TYPE] = createArchetypeData();
  collectArchetypeTabs();
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Item, MODULE_ID, createArchetypeSheet(), {
    types: [ARCHETYPE_TYPE],
    makeDefault: true
  });
  registerArchetypeEffects();
  registerArchetypeListing();
}
