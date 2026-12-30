import { MODULE_ID } from "../settings.mjs";
import { settingChanges, storeSettings } from "../Presets/apply.mjs";
import { JOINED_SETTING, PERSONAL_SCOPES } from "../Presets/data.mjs";
import { DEFAULTS_SETTING, playerDefaults } from "./data.mjs";
import { PersonalSettings } from "./windows.mjs";

const LANG = "MERRITT_QOL.Personal";
const MENU = "personalMenu";
const APPLIED = `${MODULE_ID}.playerDefaultsApplied`;

async function joinWorld() {
  if (sessionStorage.getItem(APPLIED)) {
    sessionStorage.removeItem(APPLIED);
    ui.notifications.info(`${LANG}.Applied`, { localize: true });
  }
  if (game.user.isGM || game.settings.get(MODULE_ID, JOINED_SETTING)) return;
  const { rows } = settingChanges({ settings: playerDefaults() }, PERSONAL_SCOPES);
  await storeSettings([...rows, { setting: game.settings.settings.get(`${MODULE_ID}.${JOINED_SETTING}`), value: true }]);
  if (!rows.length) return;
  sessionStorage.setItem(APPLIED, "1");
  foundry.utils.debouncedReload();
}

export function registerPersonal() {
  const fields = foundry.data.fields;
  game.settings.register(MODULE_ID, DEFAULTS_SETTING, {
    name: `${LANG}.WorldTitle`,
    scope: "world",
    config: false,
    type: new fields.ObjectField({ required: false, nullable: true, initial: null })
  });
  game.settings.register(MODULE_ID, JOINED_SETTING, {
    scope: "user",
    config: false,
    type: new fields.BooleanField({ initial: false })
  });
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: `${LANG}.Title`,
    label: `${LANG}.Open`,
    hint: `${LANG}.Hint`,
    icon: "fa-solid fa-user-gear",
    type: PersonalSettings,
    restricted: false
  });
  Hooks.once("ready", joinWorld);
}
