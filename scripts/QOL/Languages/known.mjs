import { OUTCOMES } from "./data.mjs";

function resolveWith(removed) {
  const byKey = new Map(removed.map((language) => [language.key, language]));
  const resolve = (key, passed = new Set()) => {
    const language = byKey.get(key);
    if (!language || passed.has(key)) return key;
    if (language.outcome === OUTCOMES.forget) return null;
    if (language.outcome === OUTCOMES.replace) return resolve(language.replacement, passed.add(key));
    return game.i18n.localize(language.name);
  };
  return (keys) => new Set([...keys].map((key) => resolve(key)).filter((key) => key !== null));
}

export function resolveRemovedLanguages(removed) {
  if (!removed.length) return;
  const resolve = resolveWith(removed);

  pf1.components.Trait = class extends pf1.components.Trait {
    constructor(base, definitions) {
      super(base && definitions === pf1.config.languages ? resolve(base) : base, definitions);
    }
  };

  const { prototype } = pf1.applications.TraitSelector;
  const { _initialize } = prototype;
  prototype._initialize = function (...args) {
    _initialize.apply(this, args);
    if (!this.path.endsWith("languages")) return;
    const { standard, custom } = this._trait;
    const known = resolve([...standard, ...custom]);
    const listed = new Set(this.options.choices.map((choice) => choice.value));
    this._trait = {
      standard: known.intersection(listed),
      custom: known.difference(listed)
    };
  };
}
