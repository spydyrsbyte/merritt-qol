import { MODULE_ID } from "../settings.mjs";
import { TABS_MENU, registerActorTabs } from "./registry.mjs";
import { registerActorOptionsTab } from "./sheet.mjs";
import { ActorTabsConfig } from "./config.mjs";

function registerTabsMenu() {
  game.settings.registerMenu(MODULE_ID, TABS_MENU, {
    name: "MERRITT_QOL.ActorOptions.Menu.Title",
    label: "MERRITT_QOL.ActorOptions.Menu.Label",
    hint: "MERRITT_QOL.ActorOptions.Menu.Hint",
    icon: "fa-solid fa-gear",
    type: ActorTabsConfig,
    restricted: false
  });
}

export function registerActorOptions() {
  registerActorTabs();
  registerTabsMenu();
  registerActorOptionsTab();
}
