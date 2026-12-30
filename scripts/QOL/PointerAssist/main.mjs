import { MODULE_ID } from "../settings.mjs";
import { registerHotkey } from "../Hotkeys/registry.mjs";
import { POINTER_ROLES, PointerAssistConfig } from "./config.mjs";

const LANG = "MERRITT_QOL.PointerAssist";
const MENU = "pointerAssistMenu";
const MARKER = "merrittQolPointer";
const ACTIONS = Object.freeze({
  ping: { setting: POINTER_ROLES.ping, hotkey: "pointerPing", label: "Ping", role: "PLAYER", pull: false, style: "PULSE" },
  pull: { setting: POINTER_ROLES.pull, hotkey: "pointerPull", label: "Pull", role: "ASSISTANT", pull: true, style: "PULL" }
});
const ROLE_LABELS = Object.freeze({ PLAYER: "USER.RolePlayer", TRUSTED: "USER.RoleTrusted", ASSISTANT: "USER.RoleAssistant", GAMEMASTER: "USER.RoleGamemaster" });

function mayPoint(user, action) {
  return user.hasRole(game.settings.get(MODULE_ID, ACTIONS[action].setting));
}

function point(action) {
  if (!canvas.ready) return false;
  if (!mayPoint(game.user, action)) {
    ui.notifications.warn(`${LANG}.NotAllowed`, { localize: true });
    return true;
  }
  const { pull, style } = ACTIONS[action];
  canvas.ping(canvas.mousePosition, { pull, style: CONFIG.Canvas.pings.types[style], [MARKER]: action });
  return true;
}

function pointerControls(ControlsLayer) {
  return class PointerControlsLayer extends ControlsLayer {
    async handlePing(user, position, options = {}) {
      const { [MARKER]: action, ...ping } = options;
      if (!(action in ACTIONS)) return super.handlePing(user, position, ping);
      if (!mayPoint(user, action)) return;
      if (ping.pull && !user.isGM && !user.isSelf && canvas.ready && canvas.scene?.id === ping.scene && position) {
        await canvas.animatePan({ x: position.x, y: position.y, scale: ping.zoom, duration: CONFIG.Canvas.pings.pullSpeed });
      }
      return super.handlePing(user, position, ping);
    }
  };
}

export function registerPointerAssist() {
  for (const [action, { setting, hotkey, label, role }] of Object.entries(ACTIONS)) {
    game.settings.register(MODULE_ID, setting, {
      name: `${LANG}.${label}.Role`,
      hint: `${LANG}.${label}.RoleHint`,
      scope: "world",
      config: false,
      type: new foundry.data.fields.StringField({ required: true, blank: false, initial: role, choices: ROLE_LABELS })
    });
    registerHotkey({
      id: hotkey,
      label: `${LANG}.${label}.Hotkey`,
      hint: `${LANG}.${label}.HotkeyHint`,
      onDown: () => point(action)
    });
  }
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: `${LANG}.Title`,
    label: `${LANG}.Label`,
    hint: `${LANG}.Hint`,
    icon: "fa-solid fa-location-crosshairs",
    type: PointerAssistConfig,
    restricted: true
  });
  const { controls } = CONFIG.Canvas.layers;
  controls.layerClass = pointerControls(controls.layerClass);
}
