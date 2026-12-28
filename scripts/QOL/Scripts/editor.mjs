import { MODULE_ID } from "../settings.mjs";
import { CUSTOM_CATEGORY } from "./categories.mjs";
import { RUN_ON_CHOICES, SCRIPT_HOOKS_FLAG, scriptHook } from "./custom.mjs";

const HOOK_INPUT = "merrittQolHook";
const RUN_ON_INPUT = "merrittQolRunOn";

function flagPath(scriptId) {
  return `flags.${MODULE_ID}.${SCRIPT_HOOKS_FLAG}.${scriptId}`;
}

function customFields(app) {
  const { hook, runOn } = scriptHook(app.item, app.scriptCall.id);
  const fields = document.createElement("div");
  fields.classList.add("merritt-qol-script-hook", "flexrow");
  const options = RUN_ON_CHOICES.map((choice) => `<option value="${choice}" ${choice === runOn ? "selected" : ""}>${game.i18n.localize(`MERRITT_QOL.Scripts.RunOn.${choice}`)}</option>`).join("");
  fields.innerHTML = `
    <div class="hook-container">
      <label>${game.i18n.localize("MERRITT_QOL.Scripts.Hook.Label")}</label>
      <input type="text" name="${HOOK_INPUT}" value="${foundry.utils.escapeHTML(hook)}" placeholder="pf1.action.finished">
    </div>
    <div class="run-on-container">
      <label>${game.i18n.localize("MERRITT_QOL.Scripts.RunOn.Label")}</label>
      <select name="${RUN_ON_INPUT}">${options}</select>
    </div>`;
  for (const element of fields.querySelectorAll("input, select")) element.disabled = !app.isEditable;
  return fields;
}

function saveHook(app, form) {
  const item = app.item;
  const scriptId = app.scriptCall.id;
  const custom = form.elements.category?.value === CUSTOM_CATEGORY;
  const stored = item.flags?.[MODULE_ID]?.[SCRIPT_HOOKS_FLAG]?.[scriptId];
  if (!custom) {
    if (stored) item.update({ [flagPath(scriptId)]: _del });
    return;
  }
  const hook = form.elements[HOOK_INPUT].value.trim();
  const runOn = form.elements[RUN_ON_INPUT].value;
  if (stored?.hook === hook && stored?.runOn === runOn) return;
  item.update({ [flagPath(scriptId)]: { hook, runOn } });
}

function onRenderScriptEditor(app, element) {
  const form = app.form;
  const category = form?.elements.category;
  if (!category || form.querySelector(".merritt-qol-script-hook")) return;
  const fields = customFields(app);
  element.querySelector(".category-priority")?.after(fields);
  const toggle = () => { fields.hidden = category.value !== CUSTOM_CATEGORY; };
  toggle();
  category.addEventListener("change", toggle);
  form.addEventListener("submit", () => {
    if (app.isEditable) saveHook(app, form);
  });
}

function onPreUpdateItem(item, changed, options) {
  const scriptId = options.pf1?.scriptId;
  if (options.pf1?.action !== "deleteScript" || !scriptId) return;
  if (item.flags?.[MODULE_ID]?.[SCRIPT_HOOKS_FLAG]?.[scriptId]) foundry.utils.setProperty(changed, flagPath(scriptId), _del);
}

export function registerScriptEditor() {
  Hooks.on("renderScriptEditor", onRenderScriptEditor);
  Hooks.on("preUpdateItem", onPreUpdateItem);
}
