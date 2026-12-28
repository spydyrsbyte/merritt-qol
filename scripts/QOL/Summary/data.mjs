export const TIERS = Object.freeze(["blue", "green", "orange", "red"]);

export const MONSTER_STATS = Object.freeze([
  { cr: 1, hp: 15, ac: 12, lowAttack: 1, primaryDC: 12, poorSave: 1 },
  { cr: 2, hp: 20, ac: 14, lowAttack: 3, primaryDC: 13, poorSave: 1 },
  { cr: 3, hp: 30, ac: 15, lowAttack: 4, primaryDC: 14, poorSave: 2 },
  { cr: 4, hp: 40, ac: 17, lowAttack: 6, primaryDC: 15, poorSave: 3 },
  { cr: 5, hp: 55, ac: 18, lowAttack: 7, primaryDC: 15, poorSave: 4 },
  { cr: 6, hp: 70, ac: 19, lowAttack: 8, primaryDC: 16, poorSave: 5 },
  { cr: 7, hp: 85, ac: 20, lowAttack: 10, primaryDC: 17, poorSave: 6 },
  { cr: 8, hp: 100, ac: 21, lowAttack: 11, primaryDC: 18, poorSave: 7 },
  { cr: 9, hp: 115, ac: 23, lowAttack: 12, primaryDC: 18, poorSave: 8 },
  { cr: 10, hp: 130, ac: 24, lowAttack: 13, primaryDC: 19, poorSave: 9 },
  { cr: 11, hp: 145, ac: 25, lowAttack: 14, primaryDC: 20, poorSave: 10 },
  { cr: 12, hp: 160, ac: 27, lowAttack: 15, primaryDC: 21, poorSave: 11 },
  { cr: 13, hp: 180, ac: 28, lowAttack: 16, primaryDC: 21, poorSave: 12 },
  { cr: 14, hp: 200, ac: 29, lowAttack: 17, primaryDC: 22, poorSave: 12 },
  { cr: 15, hp: 220, ac: 30, lowAttack: 18, primaryDC: 23, poorSave: 13 },
  { cr: 16, hp: 240, ac: 31, lowAttack: 19, primaryDC: 24, poorSave: 14 },
  { cr: 17, hp: 270, ac: 32, lowAttack: 20, primaryDC: 24, poorSave: 15 },
  { cr: 18, hp: 300, ac: 33, lowAttack: 21, primaryDC: 25, poorSave: 16 },
  { cr: 19, hp: 330, ac: 34, lowAttack: 22, primaryDC: 26, poorSave: 16 },
  { cr: 20, hp: 370, ac: 36, lowAttack: 23, primaryDC: 27, poorSave: 17 }
]);

export const WEALTH_BY_LEVEL = Object.freeze([
  null, 1000, 3000, 6000, 10500, 16000, 23500, 33000, 46000, 62000,
  82000, 108000, 140000, 185000, 240000, 315000, 410000, 530000, 685000, 880000
]);

export const WEALTH_BANDS = Object.freeze({ blue: 1.25, green: 0.9, orange: 0.6 });

export function benchmarkLevel(level) {
  return Math.min(Math.max(Math.trunc(level) || 1, 1), MONSTER_STATS.length);
}

export function benchmarks(level) {
  const monster = MONSTER_STATS[benchmarkLevel(level) - 1];
  return {
    monster,
    attack: { blue: monster.ac - 2, green: monster.ac - 7, orange: monster.ac - 11 },
    ac: { blue: monster.lowAttack + 20, green: monster.lowAttack + 15, orange: monster.lowAttack + 11 },
    save: { blue: monster.primaryDC - 2, green: monster.primaryDC - 7, orange: monster.primaryDC - 11 },
    spellDC: { blue: monster.poorSave + 17, green: monster.poorSave + 14, orange: monster.poorSave + 11 },
    damage: { blue: monster.hp * 0.5, green: monster.hp * 0.25, orange: monster.hp * 0.165 },
    skill: { blue: level + 10, green: level + 5, orange: null }
  };
}

export function wealthThresholds(target) {
  if (!(target > 0)) return null;
  return Object.fromEntries(Object.entries(WEALTH_BANDS).map(([tier, share]) => [tier, target * share]));
}

export function tierOf(number, thresholds) {
  if (!thresholds || !Number.isFinite(number)) return null;
  for (const tier of ["blue", "green", "orange"]) {
    if (thresholds[tier] !== null && number >= thresholds[tier]) return tier;
  }
  return "red";
}
