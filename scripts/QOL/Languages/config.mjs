import { MODULE_ID } from "../settings.mjs";
import {
  LANGUAGES_SETTING, OUTCOMES, defaultLanguages, languageKey, languageProblems, pf1DefaultLanguages, removedLanguages, sameName, storedLanguages
} from "./data.mjs";
import { deletePack, downloadPack, loadModulePacks, loadPacks, readPackFile, savePacks } from "./packs.mjs";
import { languageSpeakers } from "./speakers.mjs";

const { ApplicationV2, DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LANG = "MERRITT_QOL.Languages";
const VIEWS = ["list", "packs"];

function byName(a, b) {
  return a.name.localeCompare(b.name, game.i18n.lang);
}

export class LanguageConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-languages`,
    tag: "form",
    classes: ["merritt-qol", "language-config", "standard-form"],
    window: { title: `${LANG}.Title`, resizable: true },
    position: { width: 600, height: 720 },
    form: { handler: LanguageConfig.onSubmit, closeOnSubmit: false },
    actions: {
      showView: LanguageConfig.onShowView,
      addLanguage: LanguageConfig.onAddLanguage,
      removeLanguage: LanguageConfig.onRemoveLanguage,
      restoreLanguage: LanguageConfig.onRestoreLanguage,
      resetLanguages: LanguageConfig.onResetLanguages,
      savePack: LanguageConfig.onSavePack,
      uploadPack: LanguageConfig.onUploadPack,
      useAsDefault: LanguageConfig.onUseAsDefault,
      addFromPack: LanguageConfig.onAddFromPack,
      downloadPack: LanguageConfig.onDownloadPack,
      deletePack: LanguageConfig.onDeletePack
    }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/languages-config.hbs`, scrollable: [".merritt-qol-language-list", ".merritt-qol-language-packs"] },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  #base;
  #defaults;
  #languages;
  #removed;
  #packs = [];
  #speakers = languageSpeakers();
  #view = VIEWS[0];
  #search = "";
  #created = 0;
  #busy = false;

  constructor(options) {
    super(options);
    const stored = storedLanguages();
    const gone = removedLanguages(stored);
    const goneKeys = new Set(gone.map(({ key }) => key));
    this.#base = stored.base;
    this.#defaults = defaultLanguages(stored);
    this.#languages = [
      ...this.#defaults.map(({ key, name }) => ({ id: key, key, name: stored.renamed[key] ?? name })),
      ...stored.added.map(({ key, name }) => ({ id: key, key, name }))
    ].filter(({ key }) => !goneKeys.has(key)).sort(byName);
    this.#removed = gone.map(({ key, name, outcome, replacement }) => ({ id: key, key, name: game.i18n.localize(name), outcome, replacement })).sort(byName);
  }

  #defaultName(key) {
    return this.#defaults.find((language) => language.key === key)?.name ?? null;
  }

  async #allPacks() {
    const [own, fromModules] = await Promise.all([loadPacks(), loadModulePacks()]);
    return [
      { name: game.i18n.localize(`${LANG}.Packs.Pf1`), languages: pf1DefaultLanguages(), pf1: true, source: game.system.title },
      ...fromModules.sort(byName).map((pack) => ({ ...pack, source: pack.module })),
      ...own.sort(byName).map((pack) => ({ ...pack, own: true, source: null }))
    ];
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (this.#view === "packs") {
      try {
        this.#packs = await this.#allPacks();
      } catch (error) {
        this.#packs = [];
        ui.notifications.error(error.message);
      }
    }
    const replacements = this.#languages.filter(({ name }) => name).sort(byName);
    const removed = this.#removed.map((language) => ({
      ...language,
      speakers: this.#speakers.get(language.key)?.join(", ") ?? "",
      keep: language.outcome === OUTCOMES.keep,
      forget: language.outcome === OUTCOMES.forget,
      replacements: replacements.map(({ id, name }) => ({ id, name, selected: language.outcome === OUTCOMES.replace && language.replacement === id }))
    }));
    return Object.assign(context, {
      views: VIEWS.map((id) => ({ id, label: `${LANG}.Views.${id}`, active: id === this.#view })),
      showPacks: this.#view === "packs",
      search: this.#search,
      baseName: this.#base?.name ?? game.i18n.localize(`${LANG}.Packs.Pf1`),
      languages: this.#languages.map((language) => {
        const original = language.key ? this.#defaultName(language.key) : null;
        return { ...language, original: original !== language.name ? original : null };
      }),
      known: removed.filter(({ speakers }) => speakers),
      unknown: removed.filter(({ speakers }) => !speakers),
      packs: this.#packs.map(({ name, languages, own, source }, index) => ({
        index,
        name,
        own,
        details: [game.i18n.format(`${LANG}.Packs.Count`, { count: languages.length }), source].filter(Boolean).join(" · ")
      })),
      buttons: [
        { type: "button", action: "resetLanguages", icon: "fa-solid fa-arrow-rotate-left", label: `${LANG}.Reset` },
        { type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }
      ]
    });
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const search = this.element.querySelector("input[type=search]");
    search?.addEventListener("input", () => {
      this.#search = search.value;
      this.#filterRows();
    });
    this.#filterRows();
    this.element.querySelector("input[name=packName]")?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      LanguageConfig.onSavePack.call(this);
    });
    const upload = this.element.querySelector("input[type=file]");
    upload?.addEventListener("change", () => this.#work(() => this.#storeUploaded(upload.files[0])));
  }

  #filterRows() {
    const wanted = this.#search.trim().toLowerCase();
    for (const row of this.element.querySelectorAll(".language[data-id]")) {
      const { value } = row.querySelector("input[type=text]");
      row.hidden = !!wanted && !!value && !value.toLowerCase().includes(wanted);
    }
  }

  #readForm() {
    for (const language of this.#languages) {
      const input = this.element.querySelector(`.language[data-id="${language.id}"] input[type=text]`);
      if (input) language.name = input.value.trim();
    }
    for (const language of this.#removed) {
      const select = this.element.querySelector(`.removed[data-id="${language.id}"] select`);
      if (!select) continue;
      const [outcome, replacement = ""] = select.value.split(":");
      Object.assign(language, { outcome, replacement });
    }
  }

  #keepMissingReplacements() {
    const ids = new Set(this.#languages.map(({ id }) => id));
    for (const language of this.#removed) {
      if (language.outcome === OUTCOMES.replace && !ids.has(language.replacement)) Object.assign(language, { outcome: OUTCOMES.keep, replacement: "" });
    }
  }

  #useDefaults(defaults, base) {
    const before = [...this.#languages, ...this.#removed].filter(({ key }) => key);
    const keys = new Set(defaults.map(({ key }) => key));
    this.#base = base;
    this.#defaults = defaults;
    this.#languages = defaults.map(({ key, name }) => ({ id: key, key, name })).sort(byName);
    this.#removed = before.filter(({ key }) => !keys.has(key)).map(({ id, key, name, outcome, replacement }) => {
      const same = this.#languages.find((language) => sameName(language.name, name));
      if (same && !outcome) return { id, key, name, outcome: OUTCOMES.replace, replacement: same.id };
      return { id, key, name, outcome: outcome ?? OUTCOMES.keep, replacement: replacement ?? "" };
    }).sort(byName);
    this.#keepMissingReplacements();
  }

  #assignKeys() {
    const taken = new Set([...this.#languages, ...this.#removed].map(({ key }) => key).filter(Boolean));
    for (const language of this.#languages) {
      if (language.key || !language.name) continue;
      const index = this.#removed.findIndex(({ name }) => sameName(name, language.name));
      if (index >= 0) [{ key: language.key }] = this.#removed.splice(index, 1);
      else language.key = languageKey(language.name, taken);
      taken.add(language.key);
    }
  }

  #showProblems() {
    const problems = languageProblems(this.#languages);
    for (const problem of problems) ui.notifications.error(problem.key, { format: problem.data ?? {} });
    return problems.length > 0;
  }

  async #work(task) {
    if (this.#busy) return;
    this.#busy = true;
    try {
      await task();
    } catch (error) {
      console.error(`${MODULE_ID} | Language packs failed.`, error);
      ui.notifications.error(error.message);
    } finally {
      this.#busy = false;
    }
  }

  async #store(packs) {
    const own = await loadPacks();
    const replaced = packs.filter(({ name }) => own.some((pack) => sameName(pack.name, name)));
    if (replaced.length) {
      const names = replaced.map(({ name }) => foundry.utils.escapeHTML(name)).join(", ");
      const confirmed = await DialogV2.confirm({
        window: { title: `${LANG}.Packs.Replace` },
        content: `<p>${game.i18n.format(`${LANG}.Packs.ReplaceText`, { names })}</p>`
      });
      if (!confirmed) return;
    }
    await savePacks(packs);
    await this.render();
  }

  async #storeUploaded(file) {
    if (file) await this.#store(await readPackFile(file));
  }

  #packOf(target) {
    return this.#packs[Number(target.closest("[data-pack]").dataset.pack)];
  }

  static onShowView(event, target) {
    this.#readForm();
    this.#view = target.dataset.view;
    this.render();
  }

  static async onAddLanguage() {
    this.#readForm();
    const id = `new-${++this.#created}`;
    this.#languages.unshift({ id, key: null, name: "" });
    await this.render();
    this.element.querySelector(`.language[data-id="${id}"] input[type=text]`).focus();
  }

  static onRemoveLanguage(event, target) {
    this.#readForm();
    const { id } = target.closest("[data-id]").dataset;
    const index = this.#languages.findIndex((language) => language.id === id);
    const [{ key, name }] = this.#languages.splice(index, 1);
    if (key) this.#removed.push({ id, key, name: name || this.#defaultName(key) || key, outcome: OUTCOMES.keep, replacement: "" });
    this.#removed.sort(byName);
    this.#keepMissingReplacements();
    this.render();
  }

  static onRestoreLanguage(event, target) {
    this.#readForm();
    const { id } = target.closest("[data-id]").dataset;
    const index = this.#removed.findIndex((language) => language.id === id);
    const [{ key, name }] = this.#removed.splice(index, 1);
    this.#languages.push({ id, key, name });
    this.#languages.sort(byName);
    this.render();
  }

  static onResetLanguages() {
    this.#readForm();
    this.#useDefaults(this.#defaults, this.#base);
    this.#view = VIEWS[0];
    this.render();
  }

  static onSavePack() {
    this.#readForm();
    const name = this.element.querySelector("input[name=packName]").value.trim();
    if (!name) return ui.notifications.error(`${LANG}.Packs.NeedsName`, { localize: true });
    if (!this.#languages.length) return ui.notifications.error(`${LANG}.Packs.Empty`, { localize: true });
    if (this.#showProblems()) return;
    this.#assignKeys();
    return this.#work(() => this.#store([{ name, languages: this.#languages.map((language) => ({ key: language.key, name: language.name })) }]));
  }

  static onUploadPack() {
    this.element.querySelector("input[type=file]").click();
  }

  static onUseAsDefault(event, target) {
    const { name, languages, pf1 } = this.#packOf(target);
    this.#useDefaults(languages, pf1 ? null : { name, languages });
    this.#view = VIEWS[0];
    this.render();
  }

  static onAddFromPack(event, target) {
    const { languages } = this.#packOf(target);
    const missing = languages.filter(({ key, name }) => !this.#languages.some((language) => language.key === key || sameName(language.name, name)));
    const keys = new Set(missing.map(({ key }) => key));
    this.#removed = this.#removed.filter(({ key }) => !keys.has(key));
    this.#languages.push(...missing.map(({ key, name }) => ({ id: key, key, name })));
    this.#languages.sort(byName);
    this.#view = VIEWS[0];
    ui.notifications.info(`${LANG}.Packs.Added`, { format: { count: missing.length } });
    this.render();
  }

  static onDownloadPack(event, target) {
    downloadPack(this.#packOf(target));
  }

  static onDeletePack(event, target) {
    const { name } = this.#packOf(target);
    return this.#work(async () => {
      const confirmed = await DialogV2.confirm({
        window: { title: `${LANG}.Packs.Delete` },
        content: `<p>${game.i18n.format(`${LANG}.Packs.DeleteText`, { name: foundry.utils.escapeHTML(name) })}</p>`
      });
      if (!confirmed) return;
      await deletePack(name);
      await this.render();
    });
  }

  #result() {
    const listed = this.#languages.map(({ id, key, name }) => ({ id, key, name, original: this.#defaultName(key) }));
    const keys = new Map(listed.map(({ id, key }) => [id, key]));
    return {
      base: this.#base,
      renamed: Object.fromEntries(listed.filter(({ name, original }) => original !== null && original !== name).map(({ key, name }) => [key, name])),
      added: listed.filter(({ original }) => original === null).map(({ key, name }) => ({ key, name })),
      removed: this.#removed.map(({ key, name, outcome, replacement }) => ({ key, name, outcome, replacement: keys.get(replacement) ?? "" }))
    };
  }

  static async onSubmit() {
    this.#readForm();
    if (this.#showProblems()) return;
    this.#assignKeys();
    this.#keepMissingReplacements();
    await game.settings.set(MODULE_ID, LANGUAGES_SETTING, this.#result());
    await this.close();
    await foundry.applications.settings.SettingsConfig.reloadConfirm({ world: true });
  }
}
