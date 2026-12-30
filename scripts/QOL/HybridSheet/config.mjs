import { MODULE_ID } from "../settings.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const HYBRID_SETTING = "hybridSheet";

export class HybridSheetConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-hybrid-sheet`,
    tag: "form",
    classes: ["merritt-qol", "hybrid-sheet-config", "standard-form"],
    window: { title: "MERRITT_QOL.HybridSheet.Title" },
    position: { width: 480, height: "auto" },
    form: { handler: HybridSheetConfig.onSubmit, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/hybrid-sheet-config.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  async _prepareContext(options) {
    const { type, name, hint } = game.settings.settings.get(`${MODULE_ID}.${HYBRID_SETTING}`);
    const value = game.settings.get(MODULE_ID, HYBRID_SETTING);
    return Object.assign(await super._prepareContext(options), {
      group: type.toFormGroup({ label: name, hint, localize: true }, { value, name: HYBRID_SETTING, localize: true }).outerHTML,
      buttons: [{ type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }]
    });
  }

  static async onSubmit(event, form, formData) {
    await game.settings.set(MODULE_ID, HYBRID_SETTING, formData.object[HYBRID_SETTING]);
  }
}
