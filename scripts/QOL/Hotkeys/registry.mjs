import { MODULE_ID } from "../settings.mjs";

export function registerHotkey({ id, label, hint, onDown, keys = [], restricted = false }) {
  game.keybindings.register(MODULE_ID, id, {
    name: label,
    hint,
    editable: keys,
    restricted,
    onDown
  });
}
