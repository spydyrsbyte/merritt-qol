import { MODULE_ID } from "../settings.mjs";
import { ACTOR_TAB_HOOK } from "../ActorOptions/registry.mjs";

const TAB_ID = "item-editor";
const TEMPLATE = `modules/${MODULE_ID}/templates/item-editor.hbs`;

function typeLabel(type) {
  return game.i18n.localize(CONFIG.Item.typeLabels[type] ?? type);
}

function itemEntry(item) {
  const system = item.system ?? {};
  return {
    id: item.id,
    name: item.name,
    img: item.img,
    container: item.inContainer ? item.container?.name ?? "" : "",
    hasQuantity: typeof system.quantity === "number",
    quantity: system.quantity,
    hasEquipped: typeof system.equipped === "boolean",
    equipped: system.equipped
  };
}

function editorContext({ actor }) {
  const groups = new Map();
  for (const item of actor.items) {
    if (!groups.has(item.type)) groups.set(item.type, { type: item.type, label: typeLabel(item.type), items: [] });
    groups.get(item.type).items.push(itemEntry(item));
  }
  const collator = new Intl.Collator(game.i18n.lang);
  const sorted = [...groups.values()].sort((a, b) => collator.compare(a.label, b.label));
  for (const group of sorted) {
    group.items.sort((a, b) => collator.compare(a.name, b.name));
    group.hasEquipped = group.items.some((entry) => entry.hasEquipped);
  }
  return { groups: sorted };
}

function updateItem(actor, input, data) {
  const item = actor.items.get(input.closest("li").dataset.itemId);
  return item?.update(data);
}

function activateEditor(element, { actor }) {
  for (const input of element.querySelectorAll("input[data-field=\"name\"]")) {
    input.addEventListener("change", (event) => {
      event.stopPropagation();
      const name = input.value.trim();
      if (name) updateItem(actor, input, { name });
      else input.value = input.defaultValue;
    });
  }
}

export function registerItemEditor() {
  Hooks.once(ACTOR_TAB_HOOK, ({ register }) => register({
    id: TAB_ID,
    label: "MERRITT_QOL.ItemEditor.Label",
    icon: "fa-solid fa-boxes-stacked",
    template: TEMPLATE,
    context: editorContext,
    onRender: activateEditor
  }));
}
