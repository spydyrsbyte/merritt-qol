import { MODULE_ID } from "../settings.mjs";

export const COINS_SETTING = "coins";
export const COINS_MENU = "coinsMenu";
export const REQUIRED_COIN = "gp";
export const COIN_KEY = /^[a-z]{2,}$/;

export const PF1_COINS = Object.freeze({
  coins: [
    { key: "pp", name: "Platinum", abbreviation: "pp", nextCoinCount: 10 },
    { key: "gp", name: "Gold", abbreviation: "gp", nextCoinCount: 10 },
    { key: "sp", name: "Silver", abbreviation: "sp", nextCoinCount: 10 },
    { key: "cp", name: "Copper", abbreviation: "cp", nextCoinCount: null }
  ],
  priceCoin: "gp"
});

export function storedCoins() {
  return game.settings.get(MODULE_ID, COINS_SETTING);
}

export function smallestCoinWorth(coins) {
  const worth = {};
  let running = 1;
  for (let index = coins.length - 1; index >= 0; index--) {
    if (index < coins.length - 1) running *= coins[index].nextCoinCount;
    worth[coins[index].key] = running;
  }
  return worth;
}

export function coinProblems({ coins, priceCoin }) {
  const problems = [];
  const keys = coins.map((coin) => coin.key);
  if (!coins.length) problems.push({ key: "MERRITT_QOL.Coins.Problems.None" });
  for (const coin of coins) {
    if (!COIN_KEY.test(coin.key)) problems.push({ key: "MERRITT_QOL.Coins.Problems.Key", data: { key: coin.key } });
    if (!coin.name.trim() || !coin.abbreviation.trim()) problems.push({ key: "MERRITT_QOL.Coins.Problems.Names", data: { key: coin.key } });
  }
  coins.slice(0, -1).forEach((coin) => {
    if (!Number.isInteger(coin.nextCoinCount) || coin.nextCoinCount < 2) problems.push({ key: "MERRITT_QOL.Coins.Problems.Count", data: { key: coin.key } });
  });
  if (new Set(keys).size !== keys.length) problems.push({ key: "MERRITT_QOL.Coins.Problems.Duplicate" });
  if (!keys.includes(REQUIRED_COIN)) problems.push({ key: "MERRITT_QOL.Coins.Problems.Required", data: { key: REQUIRED_COIN } });
  else if (keys.at(-1) === REQUIRED_COIN) problems.push({ key: "MERRITT_QOL.Coins.Problems.RequiredSmallest", data: { key: REQUIRED_COIN } });
  if (!keys.includes(priceCoin)) problems.push({ key: "MERRITT_QOL.Coins.Problems.PriceCoin" });
  return problems;
}
