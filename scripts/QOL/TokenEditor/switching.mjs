import { MODULE_ID } from "../settings.mjs";
import { registerHotkey } from "../Hotkeys/registry.mjs";
import { activeLook, looksOf, switchToken } from "./looks.mjs";

const PALETTE = `${MODULE_ID}-looks`;
const LABEL = "MERRITT_QOL.TokenEditor.Looks.Switch";

function lookButton(app, look, active) {
  const video = foundry.helpers.media.VideoHelper.hasVideoExtension(look.src);
  const image = document.createElement(video ? "video" : "img");
  image.src = look.src;
  if (video) Object.assign(image, { muted: true, loop: true, autoplay: true });
  image.className = "merritt-qol-look";
  image.classList.toggle("active", active);
  image.dataset.tooltipText = look.name;
  image.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    await switchToken(app.document, look);
    if (app.rendered) app.render();
  });
  return image;
}

function addPalette(app, element) {
  const token = app.document;
  if (!token?.actor || !token.isOwner) return;
  const looks = looksOf(token.actor);
  const column = element.querySelector(".col.right");
  if (!looks.length || !column) return;
  const active = activeLook(looks, token._source);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-icon";
  Object.assign(button.dataset, { action: "togglePalette", palette: PALETTE, tooltip: "" });
  button.setAttribute("aria-label", game.i18n.localize(LABEL));
  button.innerHTML = `<i class="fa-solid fa-masks-theater" inert></i>`;
  const palette = document.createElement("div");
  palette.className = "palette merritt-qol-looks-palette";
  palette.dataset.palette = PALETTE;
  palette.append(...looks.map((look) => lookButton(app, look, look === active)));
  column.append(button, palette);
}

function nextLook(token) {
  const looks = looksOf(token.actor);
  if (!looks.length) return null;
  const next = looks[(looks.indexOf(activeLook(looks, token._source)) + 1) % looks.length];
  return { token, look: next };
}

function switchSelected() {
  const tokens = (canvas.tokens?.controlled ?? []).map(({ document }) => document).filter((token) => token.actor && token.isOwner);
  const distinct = new Map(tokens.map((token) => [token.actor.uuid, token]));
  const switches = Array.from(distinct.values(), nextLook).filter(Boolean);
  for (const { token, look } of switches) switchToken(token, look);
  return switches.length > 0;
}

export function registerSwitching() {
  Hooks.on("renderTokenHUD", addPalette);
  registerHotkey({
    id: "nextTokenLook",
    label: "MERRITT_QOL.TokenEditor.Looks.Hotkey",
    hint: "MERRITT_QOL.TokenEditor.Looks.HotkeyHint",
    onDown: switchSelected
  });
}
