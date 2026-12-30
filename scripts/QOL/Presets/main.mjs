import { MODULE_ID } from "../settings.mjs";
import { applyModules, clearPending, moduleChanges } from "./apply.mjs";
import { PENDING_SETTING } from "./data.mjs";
import { PresetReview, PresetSave } from "./picker.mjs";
import { deletePreset, exportPreset, importPresets, loadPresets } from "./storage.mjs";

const { ApplicationV2, DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LANG = "MERRITT_QOL.Presets";
const MENU = "presetsMenu";
const MODULES_TEMPLATE = `modules/${MODULE_ID}/templates/presets/modules.hbs`;

async function attempt(task) {
  try {
    return await task();
  } catch (error) {
    console.error(`${MODULE_ID} | Presets failed.`, error);
    ui.notifications.error(error.message);
    return null;
  }
}

async function startPreset(preset) {
  const changes = moduleChanges(preset);
  if (![changes.on, changes.off, changes.featuresOn, changes.featuresOff].some(({ length }) => length)) {
    if (changes.missing.length) ui.notifications.warn(game.i18n.format(`${LANG}.MissingModules`, { modules: changes.missing.join(", ") }));
    await new PresetReview({ preset }).render({ force: true });
    return;
  }
  const content = await foundry.applications.handlebars.renderTemplate(MODULES_TEMPLATE, changes);
  const confirmed = await DialogV2.confirm({
    window: { title: game.i18n.format(`${LANG}.LoadTitle`, { name: preset.name }) },
    position: { width: 480 },
    content,
    yes: { label: `${LANG}.ChangeModules`, icon: "fa-solid fa-check" },
    no: { label: "COMMON.Cancel" }
  });
  if (confirmed) await applyModules(preset, changes);
}

class PresetList extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-presets`,
    classes: ["merritt-qol", "preset-list", "standard-form"],
    window: { title: `${LANG}.Title`, resizable: true },
    position: { width: 560, height: "auto" },
    actions: {
      savePreset: PresetList.onSave,
      importPreset: PresetList.onImport,
      loadPreset: PresetList.onLoad,
      exportPreset: PresetList.onExport,
      deletePreset: PresetList.onDelete
    }
  };

  static PARTS = {
    list: { template: `modules/${MODULE_ID}/templates/presets/list.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  #presets = [];

  async _prepareContext(options) {
    const loaded = await attempt(loadPresets);
    this.#presets = (loaded ?? []).sort((a, b) => b.created - a.created);
    const rows = this.#presets.map(({ id, name, created, world, modules, settings }) => ({
      id,
      name,
      details: game.i18n.format(`${LANG}.Details`, { world: world?.title ?? "", date: new Date(created).toLocaleDateString(game.i18n.lang), modules: modules.length, settings: settings.length })
    }));
    return Object.assign(await super._prepareContext(options), {
      rows,
      buttons: [
        { type: "button", action: "savePreset", icon: "fa-solid fa-save", label: `${LANG}.Save`, disabled: !loaded },
        { type: "button", action: "importPreset", icon: "fa-solid fa-file-import", label: `${LANG}.Import`, disabled: !loaded }
      ]
    });
  }

  #preset(target) {
    return this.#presets.find(({ id }) => id === target.closest("[data-preset]").dataset.preset);
  }

  static async onSave() {
    await new PresetSave({ presets: this.#presets, onSaved: () => this.render() }).render({ force: true });
  }

  static onImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", async () => {
      const [file] = input.files;
      const imported = file && await attempt(() => importPresets(file));
      if (!imported) return;
      ui.notifications.info(game.i18n.format(`${LANG}.Imported`, { names: imported.map(({ name }) => name).join(", ") }));
      if (this.rendered) this.render();
    });
    input.click();
  }

  static async onLoad(event, target) {
    await attempt(() => startPreset(this.#preset(target)));
  }

  static onExport(event, target) {
    exportPreset(this.#preset(target));
  }

  static async onDelete(event, target) {
    const { id, name } = this.#preset(target);
    const confirmed = await DialogV2.confirm({
      window: { title: `${LANG}.Delete` },
      content: `<p>${foundry.utils.escapeHTML(game.i18n.format(`${LANG}.DeleteText`, { name }))}</p>`
    });
    if (!confirmed) return;
    await attempt(() => deletePreset(id));
    this.render();
  }
}

async function resumePreset() {
  const pending = game.settings.get(MODULE_ID, PENDING_SETTING);
  if (!pending || pending.user !== game.user.id) return;
  const preset = (await loadPresets()).find(({ id }) => id === pending.preset);
  if (preset) await new PresetReview({ preset, resumed: true }).render({ force: true });
  else await clearPending();
}

export function registerPresets() {
  game.settings.register(MODULE_ID, PENDING_SETTING, {
    scope: "world",
    config: false,
    type: new foundry.data.fields.ObjectField({ required: false, nullable: true, initial: null })
  });
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: `${LANG}.Title`,
    label: `${LANG}.Open`,
    hint: `${LANG}.Hint`,
    icon: "fa-solid fa-sliders",
    type: PresetList,
    restricted: true
  });
  Hooks.once("ready", () => attempt(resumePreset));
}
