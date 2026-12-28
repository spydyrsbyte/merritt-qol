import { MODULE_ID } from "../settings.mjs";
import { TABS_SETTING, defaultTabLayout, registeredActorTab, tabLayout } from "./registry.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class ActorTabsConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-actor-tabs`,
    tag: "form",
    classes: ["merritt-qol", "actor-tabs-config", "standard-form"],
    window: { title: "MERRITT_QOL.ActorOptions.Menu.Title", resizable: true },
    position: { width: 420, height: "auto" },
    form: { handler: ActorTabsConfig.onSubmit, closeOnSubmit: true },
    actions: { resetTabs: ActorTabsConfig.onResetTabs }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/actor-tabs-config.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  #draft = tabLayout();

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const rows = [];
    this.#draft.forEach((entry, index) => {
      const tab = registeredActorTab(entry.id);
      if (tab) rows.push({ index, enabled: entry.enabled, icon: tab.icon, label: game.i18n.localize(tab.label) });
    });
    return Object.assign(context, {
      rows,
      buttons: [
        { type: "button", action: "resetTabs", icon: "fa-solid fa-arrow-rotate-left", label: "MERRITT_QOL.ActorOptions.Menu.Reset" },
        { type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }
      ]
    });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    for (const row of this.element.querySelectorAll("li[data-index]")) {
      row.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData("text/plain", row.dataset.index);
        event.dataTransfer.effectAllowed = "move";
        row.classList.add("dragging");
      });
      row.addEventListener("dragend", () => row.classList.remove("dragging"));
      row.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      });
      row.addEventListener("drop", (event) => {
        event.preventDefault();
        const from = Number(event.dataTransfer.getData("text/plain"));
        const to = Number(row.dataset.index);
        if (!Number.isInteger(from) || from === to) return;
        this.#readForm();
        const [moved] = this.#draft.splice(from, 1);
        this.#draft.splice(to, 0, moved);
        this.render();
      });
    }
  }

  #readForm() {
    for (const input of this.element.querySelectorAll("input[data-index]")) {
      const entry = this.#draft[Number(input.dataset.index)];
      if (entry) entry.enabled = input.checked;
    }
  }

  static onResetTabs() {
    this.#draft = defaultTabLayout();
    this.render();
  }

  static async onSubmit() {
    this.#readForm();
    await game.settings.set(MODULE_ID, TABS_SETTING, this.#draft.map(({ id, enabled }) => ({ id, enabled })));
  }
}
