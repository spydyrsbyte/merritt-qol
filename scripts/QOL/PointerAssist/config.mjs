import { MODULE_ID } from "../settings.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const POINTER_ROLES = Object.freeze({ ping: "pointerPingRole", pull: "pointerPullRole" });

export class PointerAssistConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-pointer-assist`,
    tag: "form",
    classes: ["merritt-qol", "pointer-assist-config", "standard-form"],
    window: { title: "MERRITT_QOL.PointerAssist.Title" },
    position: { width: 480, height: "auto" },
    form: { handler: PointerAssistConfig.onSubmit, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/pointer-assist-config.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  async _prepareContext(options) {
    const groups = Object.values(POINTER_ROLES).map((key) => {
      const { type, name, hint } = game.settings.settings.get(`${MODULE_ID}.${key}`);
      return type.toFormGroup({ label: name, hint, localize: true }, { value: game.settings.get(MODULE_ID, key), name: key, localize: true }).outerHTML;
    });
    return Object.assign(await super._prepareContext(options), {
      groups,
      buttons: [{ type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }]
    });
  }

  static async onSubmit(event, form, formData) {
    for (const key of Object.values(POINTER_ROLES)) await game.settings.set(MODULE_ID, key, formData.object[key]);
  }
}
