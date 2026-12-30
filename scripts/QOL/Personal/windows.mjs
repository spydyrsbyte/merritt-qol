import { MODULE_ID } from "../settings.mjs";
import { settingChanges, storeSettings } from "../Presets/apply.mjs";
import { PERSONAL_SCOPES } from "../Presets/data.mjs";
import { SettingPicker, changeSummary } from "../Presets/picker.mjs";
import { personalRows, playerDefaults, playerRows, readPersonalFile, savePersonalFile, savePlayerDefaults } from "./data.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LANG = "MERRITT_QOL.Personal";
const PRESETS = "MERRITT_QOL.Presets";

class PersonalSave extends SettingPicker {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-personal-save`,
    window: { title: `${LANG}.SaveFile` },
    form: { handler: PersonalSave.onSubmit }
  };

  rows = personalRows();

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), {
      before: `${PRESETS}.Default`,
      after: `${PRESETS}.Now`,
      summary: [game.i18n.localize(`${LANG}.SaveSummary`)],
      buttons: [{ type: "submit", icon: "fa-solid fa-file-export", label: `${LANG}.SaveFileButton` }]
    });
  }

  static async onSubmit() {
    await this.work(async () => {
      savePersonalFile(this.rows, this.chosenRows());
      await this.close();
    });
  }
}

class PlayerDefaultsPicker extends SettingPicker {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-player-defaults`,
    window: { title: `${LANG}.WorldTitle` },
    form: { handler: PlayerDefaultsPicker.onSubmit }
  };

  constructor({ onSaved, ...options }) {
    super(options);
    this.onSaved = onSaved;
    this.rows = playerRows();
  }

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), {
      before: `${PRESETS}.Default`,
      after: `${PRESETS}.Now`,
      summary: [game.i18n.localize(`${LANG}.SetWorldSummary`)],
      buttons: [{ type: "submit", icon: "fa-solid fa-check", label: `${LANG}.SetWorldButton` }]
    });
  }

  static async onSubmit() {
    await this.work(async () => {
      const chosen = this.chosenRows();
      await savePlayerDefaults(chosen);
      ui.notifications.info(game.i18n.format(`${LANG}.WorldSaved`, { count: chosen.length }));
      this.onSaved();
      await this.close();
    });
  }
}

class PersonalReview extends SettingPicker {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-personal-review`,
    window: { title: `${LANG}.LoadFile` },
    form: { handler: PersonalReview.onSubmit }
  };

  constructor({ data, ...options }) {
    super(options);
    this.changes = settingChanges(data, PERSONAL_SCOPES);
    this.rows = this.changes.rows;
  }

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), {
      before: `${PRESETS}.Now`,
      after: `${PRESETS}.InPreset`,
      summary: changeSummary(this.changes),
      buttons: [{ type: "submit", icon: "fa-solid fa-check", label: `${PRESETS}.Apply` }]
    });
  }

  static async onSubmit() {
    await this.work(async () => {
      const chosen = this.chosenRows();
      if (chosen.length) {
        await storeSettings(chosen);
        foundry.utils.debouncedReload();
      }
      await this.close();
    });
  }
}

export class PersonalSettings extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-personal`,
    classes: ["merritt-qol", "personal-settings", "standard-form"],
    window: { title: `${LANG}.Title` },
    position: { width: 480, height: "auto" },
    actions: {
      saveFile: PersonalSettings.onSaveFile,
      loadFile: PersonalSettings.onLoadFile,
      setWorld: PersonalSettings.onSetWorld,
      clearWorld: PersonalSettings.onClearWorld
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/personal-settings.hbs` }
  };

  async _prepareContext(options) {
    const count = playerDefaults().length;
    return Object.assign(await super._prepareContext(options), {
      isGM: game.user.isGM,
      count,
      worldState: count ? game.i18n.format(`${LANG}.WorldCount`, { count }) : game.i18n.localize(`${LANG}.WorldNone`)
    });
  }

  static async onSaveFile() {
    await new PersonalSave().render({ force: true });
  }

  static onLoadFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", async () => {
      const [file] = input.files;
      if (!file) return;
      try {
        await new PersonalReview({ data: await readPersonalFile(file) }).render({ force: true });
      } catch (error) {
        ui.notifications.error(error.message);
      }
    });
    input.click();
  }

  static async onSetWorld() {
    await new PlayerDefaultsPicker({ onSaved: () => this.rendered && this.render() }).render({ force: true });
  }

  static async onClearWorld() {
    await savePlayerDefaults([]);
    this.render();
  }
}
