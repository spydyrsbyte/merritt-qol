export const MODULE_ID = "merritt-qol";
export const LOGGING_MENU = "loggingMenu";
export const HEALTH_LOG_DETAIL = "healthLogDetail";
export const HEALTH_LOG_AUDIENCE = "healthLogAudience";
export const HEALTH_LOG_ACTORS = "healthLogActors";
export const HEALTH_LOG_DAMAGE_COLOR = "healthLogDamageColor";
export const HEALTH_LOG_HEALING_COLOR = "healthLogHealingColor";
export const HEALTH_LOG_TEXT_COLOR = "healthLogTextColor";
export const HEALTH_LOG_FONT = "healthLogFont";
export const HEALTH_LOG_FONT_SIZE = "healthLogFontSize";
export const HEALTH_LOG_BOLD = "healthLogBold";
export const HEALTH_LOG_ITALIC = "healthLogItalic";
export const HEALTH_LOG_DETAILS = ["off", "summary", "detailed"];
export const HEALTH_LOG_AUDIENCES = ["everyone", "hiddenNpcs", "owners", "gm"];
export const HEALTH_LOG_ACTOR_TYPES = ["all", "characters", "npcs"];

export const LOGGING_SETTINGS = [
  HEALTH_LOG_DETAIL,
  HEALTH_LOG_AUDIENCE,
  HEALTH_LOG_ACTORS,
  HEALTH_LOG_DAMAGE_COLOR,
  HEALTH_LOG_HEALING_COLOR,
  HEALTH_LOG_TEXT_COLOR,
  HEALTH_LOG_FONT,
  HEALTH_LOG_FONT_SIZE,
  HEALTH_LOG_BOLD,
  HEALTH_LOG_ITALIC
];

function choices(prefix, keys) {
  return Object.fromEntries(keys.map((key) => [key, `${prefix}.${key}`]));
}

function fontChoices() {
  const fonts = foundry.applications.settings.menus.FontConfig.getAvailableFontChoices();
  return { "": game.i18n.localize("MERRITT_QOL.HealthLog.Font.Default"), ...fonts };
}

function register(key, label, type) {
  game.settings.register(MODULE_ID, key, {
    name: `MERRITT_QOL.HealthLog.${label}.Label`,
    hint: `MERRITT_QOL.HealthLog.${label}.Hint`,
    scope: "world",
    config: false,
    type
  });
}

export function registerSettings() {
  const fields = foundry.data.fields;
  register(HEALTH_LOG_DETAIL, "Detail", new fields.StringField({
    required: true, blank: false, initial: "summary", choices: choices("MERRITT_QOL.HealthLog.Detail", HEALTH_LOG_DETAILS)
  }));
  register(HEALTH_LOG_AUDIENCE, "Audience", new fields.StringField({
    required: true, blank: false, initial: "everyone", choices: choices("MERRITT_QOL.HealthLog.Audience", HEALTH_LOG_AUDIENCES)
  }));
  register(HEALTH_LOG_ACTORS, "Actors", new fields.StringField({
    required: true, blank: false, initial: "all", choices: choices("MERRITT_QOL.HealthLog.Actors", HEALTH_LOG_ACTOR_TYPES)
  }));
  register(HEALTH_LOG_DAMAGE_COLOR, "DamageColor", new fields.ColorField({ required: true, nullable: false, initial: "#b40000" }));
  register(HEALTH_LOG_HEALING_COLOR, "HealingColor", new fields.ColorField({ required: true, nullable: false, initial: "#2e7d32" }));
  register(HEALTH_LOG_TEXT_COLOR, "TextColor", new fields.ColorField({ required: true, nullable: false, initial: "#ffffff" }));
  register(HEALTH_LOG_FONT, "Font", new fields.StringField({ required: true, blank: true, initial: "", choices: fontChoices }));
  register(HEALTH_LOG_FONT_SIZE, "FontSize", new fields.NumberField({ required: false, nullable: true, integer: true, min: 6, max: 64, initial: 11 }));
  register(HEALTH_LOG_BOLD, "Bold", new fields.BooleanField({ initial: false }));
  register(HEALTH_LOG_ITALIC, "Italic", new fields.BooleanField({ initial: false }));
}

export function setting(key) {
  return game.settings.get(MODULE_ID, key);
}
