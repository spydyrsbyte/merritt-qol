export function registerDamageParts() {
  const model = pf1.models.action.DamagePartModel;
  const migrateData = model.migrateData;
  model.migrateData = function (source, ...args) {
    const untyped = !source.types && !source.type;
    if (untyped) source.types = [];
    const migrated = migrateData.call(this, source, ...args);
    if (untyped) delete source.types;
    return migrated;
  };
}
