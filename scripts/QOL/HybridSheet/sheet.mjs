const LANG = "MERRITT_QOL.HybridSheet";
const HYBRID = "hybrid";
const SHEET_CLASS = "merritt-qol-hybrid";
const ALWAYS_CLASS = "merritt-qol-hybrid-always";
const LABEL_CLASS = "merritt-qol-hybrid-mode";
const USE_ACTIONS = ["useItem", "useGenericAttack"];
const USE_CONTROLS = ["useItem", "useQuickItem", "useGenericAttack"].map((action) => `[data-action="${action}"]`).join(", ");
const ROLL_GROUP = ".ability, .skill, .info-box";
const EDIT_ONLY = /^(item\.\w+\.rank|system\.(abilities\.\w+\.value|cr\.offset|details\.(cl|cr\.offset|aura\.school|area\.size|acceleration|maxSpeed)|attributes\.(hp\.base|hp\.bonus|vigor\.base|wounds\.base|init\.value|bab\.value|cmd\.value|ac\.normal\.value|hardness\.bonus|savingThrows\.\w+\.base)))$/;

const { ActorSheetPF } = pf1.applications.actor.abstract;
const chosen = new WeakSet();
const prepared = new WeakSet();
const listening = new WeakSet();

let choice = "off";
let using = false;

function isHybrid(sheet) {
  if (choice === "off" || !sheet.isEditable || sheet.limited) return false;
  return choice === "always" || chosen.has(sheet);
}

function allowUse(handler) {
  return function (event, target) {
    using = true;
    try {
      return handler.call(this, event, target);
    } finally {
      using = false;
    }
  };
}

function nextMode(toggle) {
  return function (event, target) {
    if (choice !== "selectable" || !this.isEditable) return toggle.call(this, event, target);
    if (chosen.delete(this)) {
      toggle.call(this, event, target);
      if (this.isEdit) toggle.call(this, event, target);
      return;
    }
    if (!this.isEdit) return toggle.call(this, event, target);
    event.preventDefault();
    chosen.add(this);
    this.render();
  };
}

function patchModes() {
  const { prototype } = ActorSheetPF;
  const isEdit = Object.getOwnPropertyDescriptor(prototype, "isEdit").get;
  const isPlay = Object.getOwnPropertyDescriptor(prototype, "isPlay").get;
  Object.defineProperties(prototype, {
    isEdit: { configurable: true, get() { return isHybrid(this) ? !using : isEdit.call(this); } },
    isPlay: { configurable: true, get() { return isHybrid(this) ? HYBRID : isPlay.call(this); } }
  });
  ActorSheetPF._onUseItem = allowUse(ActorSheetPF._onUseItem);
}

function prepareActions(sheet) {
  if (prepared.has(sheet)) return;
  prepared.add(sheet);
  const { actions } = sheet.options;
  for (const key of USE_ACTIONS) if (typeof actions[key] === "function") actions[key] = allowUse(actions[key]);
  actions.toggleMode = nextMode(actions.toggleMode);
}

function rollBeside(number, { shiftKey, ctrlKey, altKey, metaKey }) {
  const roll = number.closest(ROLL_GROUP)?.querySelector("[data-action^=\"roll\"]");
  roll?.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, shiftKey, ctrlKey, altKey, metaKey }));
}

function onNumberClick(sheet, event) {
  const number = event.target.closest("span.text-box");
  if (!number || !EDIT_ONLY.test(number.getAttribute("name") ?? number.dataset.for ?? "") || !isHybrid(sheet)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.type === "contextmenu") sheet._onClick(event, number);
  else rollBeside(number, event);
}

function listenToNumbers(sheet, element) {
  if (listening.has(element)) return;
  listening.add(element);
  for (const type of ["click", "contextmenu"]) element.addEventListener(type, (event) => onNumberClick(sheet, event), { capture: true });
}

function modeLabel(button) {
  const existing = button.querySelector(`.${LABEL_CLASS}`);
  if (existing) return existing;
  const label = document.createElement("span");
  label.className = `sheet-mode ${LABEL_CLASS}`;
  label.dataset.mode = HYBRID;
  label.dataset.action = "toggleMode";
  label.dataset.tooltip = `${LANG}.ModeHint`;
  label.innerHTML = `<i class="fa-solid fa-pen-ruler" inert></i> ${game.i18n.localize(`${LANG}.Mode`)}`;
  button.append(label);
  return label;
}

function showMode(element, hybrid) {
  const button = element.querySelector(".window-header .toggle-mode");
  if (!button) return;
  modeLabel(button);
  button.classList.toggle(ALWAYS_CLASS, hybrid && choice === "always");
  const edit = button.querySelector(".edit-mode");
  if (edit) edit.dataset.tooltip = choice === "selectable" ? `${LANG}.EditHint` : "PF1.SheetModes.EditHint";
}

function unlockControls(element) {
  for (const control of element.querySelectorAll(USE_CONTROLS)) {
    control.classList.remove("disabled");
    control.querySelector("h5.disabled")?.classList.replace("disabled", "rollable");
  }
  for (const controls of element.querySelectorAll(".item-controls.play-mode")) controls.classList.remove("play-mode");
  const vision = element.querySelector("[name=\"system.trigger.vision\"]");
  if (vision) vision.disabled = false;
  const units = element.querySelector("[name=\"system.trigger.units\"]");
  if (units) units.disabled = element.querySelector("[name=\"system.trigger.type\"]")?.value !== "timed";
}

function onRenderSheet(sheet, element) {
  const hybrid = isHybrid(sheet);
  element.classList.toggle(SHEET_CLASS, hybrid);
  prepareActions(sheet);
  showMode(element, hybrid);
  if (!hybrid) return;
  listenToNumbers(sheet, element);
  unlockControls(element);
}

export function useChoice(value) {
  choice = value;
}

export function renderOpenSheets() {
  for (const app of foundry.applications.instances.values()) {
    if (app instanceof ActorSheetPF && app.rendered) app.render();
  }
}

patchModes();
Hooks.on("renderActorSheetPF", onRenderSheet);
Hooks.on("closeActorSheetPF", (sheet) => chosen.delete(sheet));
