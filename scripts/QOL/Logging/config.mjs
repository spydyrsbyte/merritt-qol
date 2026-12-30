import { LOGGING_MENU, LOGGING_SETTINGS, MODULE_ID, setting } from "../settings.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LoggingConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-logging`,
    tag: "form",
    classes: ["merritt-qol", "logging-config", "standard-form"],
    window: { title: "MERRITT_QOL.Logging.Title", resizable: true },
    position: { width: 520, height: "auto" },
    form: { handler: LoggingConfig.onSubmit, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/logging-config.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const groups = LOGGING_SETTINGS.map((key) => {
      const config = game.settings.settings.get(`${MODULE_ID}.${key}`);
      return config.type.toFormGroup({ label: config.name, hint: config.hint, localize: true }, { value: setting(key), name: key, localize: true }).outerHTML;
    });
    return Object.assign(context, {
      healthLog: groups,
      buttons: [{ type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }]
    });
  }

  static async onSubmit(event, form, formData) {
    const values = formData.object;
    for (const key of LOGGING_SETTINGS) {
      if (key in values) await game.settings.set(MODULE_ID, key, values[key]);
    }
  }
}

export function registerLoggingMenu() {
  game.settings.registerMenu(MODULE_ID, LOGGING_MENU, {
    name: "MERRITT_QOL.Logging.Title",
    label: "MERRITT_QOL.Logging.Label",
    hint: "MERRITT_QOL.Logging.Hint",
    icon: "fa-solid fa-scroll",
    type: LoggingConfig,
    restricted: true
  });
}
