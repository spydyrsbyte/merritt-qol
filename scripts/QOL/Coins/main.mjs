import { MODULE_ID } from "../settings.mjs";
import { COINS_MENU, COINS_SETTING, REQUIRED_COIN, coinProblems, smallestCoinWorth, storedCoins } from "./data.mjs";
import { CoinConfig } from "./config.mjs";

function activeCoins() {
  const stored = storedCoins();
  if (!stored) return null;
  const problems = coinProblems(stored);
  if (!problems.length) return stored;
  console.warn(`${MODULE_ID} | Stored coins are unusable; keeping pf1's coins.`, problems);
  return null;
}

function applyCoins() {
  const stored = activeCoins();
  if (!stored) return;
  const worth = smallestCoinWorth(stored.coins);
  const smallest = stored.coins.at(-1).key;
  pf1.config.currencies = Object.fromEntries(stored.coins.map((coin) => [coin.key, coin.abbreviation.toUpperCase()]));
  pf1.config.currency.rate = Object.fromEntries(stored.coins.filter((coin) => coin.key !== smallest).map((coin) => [coin.key, worth[coin.key]]));
  pf1.config.currency.base = smallest;
  pf1.config.currency.standard = stored.priceCoin;
}

function applyCoinLabels() {
  const stored = activeCoins();
  if (!stored) return;
  const translations = game.i18n.translations;
  for (const coin of stored.coins) {
    foundry.utils.setProperty(translations, `PF1.Currency.Abbr.${coin.key}`, coin.abbreviation.toUpperCase());
    foundry.utils.setProperty(translations, `PF1.Currency.Full.${coin.key}`, coin.name);
    foundry.utils.setProperty(translations, `PF1.Currency.Inline.${coin.key}`, `{value} ${coin.abbreviation}`);
  }
  const worth = smallestCoinWorth(stored.coins);
  if (worth[REQUIRED_COIN] > worth[stored.priceCoin]) {
    const priceCoin = stored.coins.find((coin) => coin.key === stored.priceCoin);
    foundry.utils.setProperty(translations, `PF1.Currency.Inline.${REQUIRED_COIN}`, `{value} ${priceCoin.abbreviation}`);
  }
}

export function registerCoins() {
  game.settings.register(MODULE_ID, COINS_SETTING, {
    scope: "world",
    config: false,
    type: new foundry.data.fields.ObjectField({ required: false, nullable: true, initial: null })
  });
  game.settings.registerMenu(MODULE_ID, COINS_MENU, {
    name: "MERRITT_QOL.Coins.Title",
    label: "MERRITT_QOL.Coins.Label",
    hint: "MERRITT_QOL.Coins.Hint",
    icon: "fa-solid fa-coins",
    type: CoinConfig,
    restricted: true
  });
  applyCoins();
  Hooks.once("i18nInit", applyCoinLabels);
}
