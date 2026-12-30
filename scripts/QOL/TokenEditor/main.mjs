import { MODULE_ID } from "../settings.mjs";
import { ACTOR_TAB_HOOK } from "../ActorOptions/registry.mjs";
import { PROTOTYPE, registerLinkedTokens } from "./linked.mjs";
import { registerLookScale } from "./looks.mjs";
import { activateLooks, looksContext } from "./looks-form.mjs";
import { registerSwitching } from "./switching.mjs";

const TAB_ID = "token-editor";
const TEMPLATE = `modules/${MODULE_ID}/templates/token-editor.hbs`;
const LOOKS_TEMPLATE = `modules/${MODULE_ID}/templates/token-looks.hbs`;
const LANG = "MERRITT_QOL.TokenEditor";

const GROUPS = Object.freeze([
  { label: "TOKEN.TABS.identity", paths: ["name", "displayName", "disposition", "actorLink"] },
  { label: "TOKEN.TABS.appearance", paths: ["texture.src", "width", "height"], transform: true },
  { label: "TOKEN.TABS.resources", paths: ["displayBars", "bar1.attribute", "bar2.attribute"] },
  { label: "TOKEN.TABS.vision", paths: ["sight.enabled", "sight.range"] }
]);

function barChoices(actor) {
  const TokenDocument = foundry.utils.getDocumentClass("Token");
  const trackable = !foundry.utils.isEmpty(CONFIG.Actor.trackableAttributes);
  const source = actor.system instanceof foundry.abstract.DataModel && trackable ? actor.type : actor.system;
  return TokenDocument.getTrackedAttributeChoices(TokenDocument.getTrackedAttributes(source));
}

function fieldChoices(actor) {
  const SheetClass = CONFIG.Token.prototypeSheetClass;
  const bars = { choices: barChoices(actor), blank: true };
  return {
    displayName: { choices: SheetClass.DISPLAY_MODES, blank: false },
    disposition: { choices: SheetClass.TOKEN_DISPOSITIONS, blank: false },
    displayBars: { choices: SheetClass.DISPLAY_MODES, blank: false },
    "bar1.attribute": bars,
    "bar2.attribute": bars
  };
}

function fieldEntry(actor, path, choices) {
  const prototype = actor.prototypeToken;
  return {
    field: prototype.schema.getField(path),
    value: foundry.utils.getProperty(prototype._source, path),
    choices: choices[path]?.choices ?? null,
    blank: !!choices[path]?.blank
  };
}

async function editorContext({ actor, editable }) {
  const choices = fieldChoices(actor);
  return {
    editable,
    looksHtml: await foundry.applications.handlebars.renderTemplate(LOOKS_TEMPLATE, { looks: looksContext(actor) }),
    scale: Math.abs(actor.prototypeToken._source.texture?.scaleX ?? 1),
    rotation: actor.prototypeToken._source.rotation ?? 0,
    rotationLabel: actor.prototypeToken.schema.getField("rotation").label,
    lockRotation: fieldEntry(actor, "lockRotation", choices),
    groups: GROUPS.map((group) => ({
      label: group.label,
      transform: !!group.transform,
      entries: group.paths.map((path) => fieldEntry(actor, path, choices))
    }))
  };
}

function prototypePath(name) {
  return name.startsWith(`${PROTOTYPE}.`) ? name : `${PROTOTYPE}.${name}`;
}

function inputValue(element) {
  if (element.type === "checkbox") return element.checked;
  if (element.type === "number" || element.dataset.dtype === "Number") return element.value === "" ? null : Number(element.value);
  return element.value;
}

function scaleUpdate(actor, scale) {
  const texture = actor.prototypeToken._source.texture ?? {};
  return {
    [`${PROTOTYPE}.texture.scaleX`]: (Math.sign(texture.scaleX ?? 1) || 1) * scale,
    [`${PROTOTYPE}.texture.scaleY`]: (Math.sign(texture.scaleY ?? 1) || 1) * scale
  };
}

function openFullConfig(actor) {
  const SheetClass = CONFIG.Token.prototypeSheetClass;
  new SheetClass({ prototype: actor.prototypeToken }).render({ force: true });
}

function activateEditor(element, { actor, sheet, editable }) {
  activateLooks(element, { actor, sheet, editable });
  for (const named of element.querySelectorAll("[name]")) {
    named.dataset.path = prototypePath(named.getAttribute("name"));
    named.removeAttribute("name");
  }
  element.querySelector("[data-token-action=\"fullConfig\"]")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openFullConfig(actor);
  });
  if (!editable) {
    for (const input of element.querySelectorAll("[data-path], [data-scale]")) input.disabled = true;
    return;
  }
  element.addEventListener("change", (event) => {
    const scale = event.target.closest("[data-scale]");
    const target = scale ?? event.target.closest("[data-path]");
    if (!target) return;
    event.stopPropagation();
    if (scale) {
      const number = Number(scale.value);
      if (number > 0) actor.update(scaleUpdate(actor, number));
      return;
    }
    actor.update({ [target.dataset.path]: inputValue(target) });
  });
}

export function registerTokenEditor() {
  registerLinkedTokens();
  registerLookScale();
  registerSwitching();
  Hooks.once(ACTOR_TAB_HOOK, ({ register }) => register({
    id: TAB_ID,
    label: `${LANG}.Label`,
    icon: "fa-solid fa-circle-user",
    template: TEMPLATE,
    context: editorContext,
    onRender: activateEditor
  }));
}
