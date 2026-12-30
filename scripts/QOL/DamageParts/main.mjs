export function registerDamageParts() {
  const model = pf1.models.action.DamagePartModel;
  const migrateData = model.migrateData;
  model.migrateData = function (source, ...args) {
    const untyped = !source.types && !source.type;
    const hadTypes = "types" in source;
    const original = source.types;
    if (untyped) source.types = [];
    const migrated = migrateData.call(this, source, ...args);
    if (untyped && hadTypes) source.types = original;
    else if (untyped) delete source.types;
    return migrated;
  };
}
