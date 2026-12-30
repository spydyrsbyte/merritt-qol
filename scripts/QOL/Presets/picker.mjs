import { MODULE_ID } from "../settings.mjs";
import { applySettings, clearPending, settingChanges } from "./apply.mjs";
import { changedSettings, createPreset } from "./data.mjs";
import { addPreset, loadPresets } from "./storage.mjs";

const { ApplicationV2, DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LANG = "MERRITT_QOL.Presets";
const SHORT = 60;
const LONG = 600;

function packageTitle(namespace) {
  if (namespace === "core") return "Foundry";
  if (namespace === game.system.id) return game.system.title;
  return game.modules.get(namespace)?.title ?? namespace;
}

function cut(text, length) {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function valueText(setting, value) {
  if (typeof value === "boolean") return game.i18n.localize(value ? "COMMON.Yes" : "COMMON.No");
  const choices = setting.choices ?? setting.type?.choices;
  const label = choices && typeof choices === "object" && !Array.isArray(choices) ? choices[value] : null;
  if (typeof label === "string") return game.i18n.localize(label);
  return typeof value === "string" ? value : JSON.stringify(value);
}

function rowGroups(rows) {
  const groups = new Map();
  for (const { setting, value, initial, note, checked = !note } of rows) {
    const { namespace, id, key, name } = setting;
    if (!groups.has(namespace)) groups.set(namespace, { namespace, title: packageTitle(namespace), rows: [] });
    const [before, after] = [initial, value].map((entry) => valueText(setting, entry));
    groups.get(namespace).rows.push({
      id,
      label: name ? game.i18n.localize(name) : key,
      before: cut(before, SHORT),
      beforeFull: cut(before, LONG),
      after: cut(after, SHORT),
      afterFull: cut(after, LONG),
      checked,
      note: note ? `${LANG}.Note.${note}` : null
    });
  }
  const { compare } = new Intl.Collator(game.i18n.lang);
  for (const group of groups.values()) group.rows.sort((a, b) => compare(a.label, b.label));
  const order = ["core", game.system.id];
  const rank = ({ namespace }) => (order.includes(namespace) ? order.indexOf(namespace) : order.length);
  return Array.from(groups.values()).sort((a, b) => rank(a) - rank(b) || compare(a.title, b.title));
}

export function changeSummary({ same, missing, invalid }) {
  const summary = [game.i18n.format(`${LANG}.Same`, { count: same })];
  if (missing.length) summary.push(game.i18n.format(`${LANG}.MissingSettings`, { keys: missing.join(", ") }));
  if (invalid.length) summary.push(game.i18n.format(`${LANG}.InvalidSettings`, { keys: invalid.join(", ") }));
  return summary;
}

export class SettingPicker extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["merritt-qol", "setting-picker", "standard-form"],
    window: { resizable: true },
    position: { width: 760, height: 700 },
    form: { closeOnSubmit: false }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/presets/picker.hbs`, scrollable: [""] },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  rows = [];
  busy = false;

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), { rootId: this.id, groups: rowGroups(this.rows) });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const group of this.element.querySelectorAll("[data-group]")) {
      const all = group.querySelector("[data-group-all]");
      const inputs = Array.from(group.querySelectorAll("[data-setting]"));
      const showState = () => {
        const count = inputs.filter((input) => input.checked).length;
        all.checked = count === inputs.length;
        all.indeterminate = count > 0 && count < inputs.length;
      };
      all.addEventListener("change", () => {
        for (const input of inputs) input.checked = all.checked;
      });
      group.addEventListener("change", (event) => {
        if (event.target !== all) showState();
      });
      showState();
    }
  }

  chosenRows() {
    const chosen = new Set(Array.from(this.element.querySelectorAll("[data-setting]:checked"), (input) => input.dataset.setting));
    return this.rows.filter(({ setting }) => chosen.has(setting.id));
  }

  async work(task) {
    if (this.busy) return;
    this.busy = true;
    try {
      await task();
    } catch (error) {
      console.error(`${MODULE_ID} | Preset failed.`, error);
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
    }
  }
}

export class PresetSave extends SettingPicker {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-preset-save`,
    window: { title: `${LANG}.Save` },
    form: { handler: PresetSave.onSubmit }
  };

  constructor({ presets, onSaved, ...options }) {
    super(options);
    this.presets = presets;
    this.onSaved = onSaved;
    this.rows = changedSettings();
  }

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), {
      naming: true,
      names: this.presets.map(({ name }) => name),
      before: `${LANG}.Default`,
      after: `${LANG}.Now`,
      summary: [game.i18n.format(`${LANG}.SaveSummary`, { count: game.modules.filter((module) => module.active).length })],
      buttons: [{ type: "submit", icon: "fa-solid fa-save", label: `${LANG}.SaveButton` }]
    });
  }

  static async onSubmit(event, form, formData) {
    await this.work(async () => {
      const name = formData.object.presetName.trim();
      if (!name) return;
      const same = (await loadPresets()).find((preset) => preset.name === name);
      if (same && !await DialogV2.confirm({ window: { title: `${LANG}.Replace` }, content: `<p>${game.i18n.localize(`${LANG}.ReplaceText`)}</p>` })) return;
      await addPreset(createPreset({ id: same?.id, name, entries: this.chosenRows() }));
      this.onSaved();
      await this.close();
    });
  }
}

export class PresetReview extends SettingPicker {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-preset-review`,
    form: { handler: PresetReview.onSubmit }
  };

  constructor({ preset, resumed = false, ...options }) {
    super(options);
    this.preset = preset;
    this.resumed = resumed;
    this.applied = false;
    this.changes = settingChanges(preset);
    this.rows = this.changes.rows;
  }

  get title() {
    return game.i18n.format(`${LANG}.LoadTitle`, { name: this.preset.name });
  }

  async _prepareContext(options) {
    return Object.assign(await super._prepareContext(options), {
      before: `${LANG}.Now`,
      after: `${LANG}.InPreset`,
      summary: changeSummary(this.changes),
      buttons: [{ type: "submit", icon: "fa-solid fa-check", label: `${LANG}.Apply` }]
    });
  }

  _onClose(options) {
    super._onClose(options);
    if (this.resumed && !this.applied) clearPending();
  }

  static async onSubmit() {
    await this.work(async () => {
      const chosen = this.chosenRows();
      if (chosen.length) {
        await applySettings(this.preset, chosen, !this.resumed);
        this.applied = true;
      }
      await this.close();
    });
  }
}
