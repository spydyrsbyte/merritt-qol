import { MODULE_ID } from "../settings.mjs";
import { DISABLED_FEATURES, FEATURES } from "./list.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LANG = "MERRITT_QOL.Features";
const MENU = "featuresMenu";

export function featureName(id) {
  return game.i18n.localize(`${LANG}.List.${id}.Name`);
}

function orderedFeatures() {
  const dependents = (id) => FEATURES.filter(({ requires }) => requires[0] === id);
  return FEATURES.filter(({ requires }) => !requires.length).flatMap((feature) => [feature, ...dependents(feature.id)]);
}

export class FeaturesConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-features`,
    tag: "form",
    classes: ["merritt-qol", "features-config", "standard-form"],
    window: { title: `${LANG}.Title`, resizable: true },
    position: { width: 560, height: 720 },
    form: { handler: FeaturesConfig.onSubmit, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/features-config.hbs`, scrollable: [""] },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  async _prepareContext(options) {
    const disabled = new Set(game.settings.get(MODULE_ID, DISABLED_FEATURES));
    return Object.assign(await super._prepareContext(options), {
      rootId: this.id,
      features: orderedFeatures().map(({ id, requires }) => ({
        id,
        name: featureName(id),
        hint: `${LANG}.List.${id}.Hint`,
        needs: requires.length ? game.i18n.format(`${LANG}.Needs`, { features: requires.map(featureName).join(", ") }) : null,
        on: !disabled.has(id)
      })),
      buttons: [{ type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }]
    });
  }

  #input(id) {
    return this.element.querySelector(`[data-feature="${id}"]`);
  }

  #lockDependents() {
    for (const { id, requires } of FEATURES) this.#input(id).disabled = requires.some((other) => !this.#input(other).checked);
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this.#lockDependents();
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#lockDependents();
  }

  static async onSubmit() {
    const disabled = FEATURES.filter(({ id }) => !this.#input(id).checked).map(({ id }) => id);
    const before = new Set(game.settings.get(MODULE_ID, DISABLED_FEATURES));
    if (disabled.length === before.size && disabled.every((id) => before.has(id))) return;
    await game.settings.set(MODULE_ID, DISABLED_FEATURES, disabled);
    foundry.applications.settings.SettingsConfig.reloadConfirm({ world: true });
  }
}

export function registerFeaturesMenu() {
  const fields = foundry.data.fields;
  game.settings.register(MODULE_ID, DISABLED_FEATURES, {
    name: `${LANG}.Disabled`,
    scope: "world",
    config: false,
    type: new fields.ArrayField(new fields.StringField({ required: true, blank: false }))
  });
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: `${LANG}.Title`,
    label: `${LANG}.Label`,
    hint: `${LANG}.Hint`,
    icon: "fa-solid fa-toggle-on",
    type: FeaturesConfig,
    restricted: true
  });
}
