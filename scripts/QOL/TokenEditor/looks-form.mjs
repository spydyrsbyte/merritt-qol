import { MODULE_ID } from "../settings.mjs";
import { pf1Size } from "./linked.mjs";
import { activeLook, currentLook, looksOf, saveLooks, switchActor, tokenSource } from "./looks.mjs";

const DRAG_TYPE = `application/x-${MODULE_ID}-look`;

export function looksContext(actor) {
  const looks = looksOf(actor);
  const source = tokenSource(actor);
  const active = activeLook(looks, source);
  return {
    autoSize: !!pf1Size(actor, source.flags?.pf1?.staticSize),
    rows: looks.map((look) => ({
      ...look,
      scale: Math.abs(look.scaleX),
      active: look === active,
      video: foundry.helpers.media.VideoHelper.hasVideoExtension(look.src)
    }))
  };
}

function changeLook(look, input) {
  const { lookField } = input.dataset;
  if (lookField === "rename") look.rename = input.checked;
  else if (lookField === "name") look.name = input.value.trim();
  else if (lookField === "src") look.src = input.value || look.src;
  else {
    const number = Number(input.value);
    if (!(number > 0)) return false;
    if (lookField === "scale") {
      look.scaleX = (Math.sign(look.scaleX) || 1) * number;
      look.scaleY = (Math.sign(look.scaleY) || 1) * number;
    } else look[lookField] = number;
  }
  return true;
}

async function saveChange(actor, sheet, id, input) {
  const looks = looksOf(actor);
  const look = looks.find((entry) => entry.id === id);
  if (!look) return;
  const active = activeLook(looks, tokenSource(actor)) === look;
  if (!changeLook(look, input)) return sheet.render();
  await saveLooks(actor, looks);
  if (active) await switchActor(actor, look);
}

function moveLook(actor, id, targetId) {
  const looks = looksOf(actor);
  const from = looks.findIndex((look) => look.id === id);
  const to = looks.findIndex((look) => look.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  looks.splice(to, 0, ...looks.splice(from, 1));
  saveLooks(actor, looks);
}

function activateDragging(list, actor) {
  for (const row of list.querySelectorAll("[data-look]")) {
    const handle = row.querySelector("[data-look-handle]");
    handle.addEventListener("dragstart", (event) => {
      event.stopPropagation();
      event.dataTransfer.setData(DRAG_TYPE, row.dataset.look);
      event.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragover", (event) => {
      if (event.dataTransfer.types.includes(DRAG_TYPE)) event.preventDefault();
    });
    row.addEventListener("drop", (event) => {
      const id = event.dataTransfer.getData(DRAG_TYPE);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      moveLook(actor, id, row.dataset.look);
    });
  }
}

export function activateLooks(element, { actor, sheet, editable }) {
  const list = element.querySelector("[data-looks]");
  if (!list) return;
  if (!editable) {
    for (const input of list.querySelectorAll("[data-look-field], button")) input.disabled = true;
    return;
  }
  list.addEventListener("change", (event) => {
    event.stopPropagation();
    const input = event.target.closest("[data-look-field]");
    const id = event.target.closest("[data-look]")?.dataset.look;
    if (input && id) saveChange(actor, sheet, id, input);
  });
  list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-look-action]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const looks = looksOf(actor);
    const id = button.closest("[data-look]")?.dataset.look;
    if (button.dataset.lookAction === "add") await saveLooks(actor, [...looks, currentLook(actor)]);
    else if (button.dataset.lookAction === "delete") await saveLooks(actor, looks.filter((look) => look.id !== id));
    else {
      const look = looks.find((entry) => entry.id === id);
      if (look) await switchActor(actor, look);
      if (sheet.rendered) sheet.render();
    }
  });
  activateDragging(list, actor);
}
