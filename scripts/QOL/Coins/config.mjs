import { MODULE_ID } from "../settings.mjs";
import { COINS_SETTING, PF1_COINS, REQUIRED_COIN, coinProblems, storedCoins } from "./data.mjs";
import { convertRemovedCoins } from "./holdings.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

function pf1Coins() {
  return {
    coins: PF1_COINS.coins.map((coin) => ({ ...coin, name: game.i18n.localize(`PF1.Currency.Full.${coin.key}`) })),
    priceCoin: PF1_COINS.priceCoin
  };
}

export class CoinConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-coins`,
    tag: "form",
    classes: ["merritt-qol", "coin-config", "standard-form"],
    window: { title: "MERRITT_QOL.Coins.Title", resizable: true },
    position: { width: 640, height: "auto" },
    form: { handler: CoinConfig.onSubmit, closeOnSubmit: false },
    actions: {
      addCoin: CoinConfig.onAddCoin,
      deleteCoin: CoinConfig.onDeleteCoin,
      moveCoin: CoinConfig.onMoveCoin,
      resetCoins: CoinConfig.onResetCoins
    }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/coins-config.hbs` },
    footer: { template: "templates/generic/form-footer.hbs" }
  };

  #savedKeys;
  #draft;

  constructor(options) {
    super(options);
    const stored = storedCoins() ?? pf1Coins();
    this.#savedKeys = stored.coins.map((coin) => coin.key);
    this.#draft = {
      coins: stored.coins.map((coin) => ({ ...coin, isNew: false })),
      priceCoin: stored.priceCoin
    };
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const coins = this.#draft.coins;
    return Object.assign(context, {
      coins: coins.map((coin, index) => ({
        ...coin,
        index,
        next: coins[index + 1]?.abbreviation || coins[index + 1]?.key || "",
        smallest: index === coins.length - 1,
        first: index === 0,
        price: coin.key === this.#draft.priceCoin,
        required: coin.key === REQUIRED_COIN
      })),
      buttons: [
        { type: "button", action: "resetCoins", icon: "fa-solid fa-arrow-rotate-left", label: "MERRITT_QOL.Coins.Reset" },
        { type: "submit", icon: "fa-solid fa-save", label: "SETTINGS.Save" }
      ]
    });
  }

  #readForm() {
    const data = new foundry.applications.ux.FormDataExtended(this.element).object;
    this.#draft.coins = this.#draft.coins.map((coin, index) => ({
      ...coin,
      key: coin.isNew ? String(data[`coins.${index}.key`] ?? "").trim().toLowerCase() : coin.key,
      name: String(data[`coins.${index}.name`] ?? "").trim(),
      abbreviation: String(data[`coins.${index}.abbreviation`] ?? "").trim(),
      nextCoinCount: index === this.#draft.coins.length - 1 ? null : Number(data[`coins.${index}.nextCoinCount`])
    }));
    const priceIndex = Number(data.priceCoin);
    if (Number.isInteger(priceIndex) && this.#draft.coins[priceIndex]) this.#draft.priceCoin = this.#draft.coins[priceIndex].key;
  }

  static onAddCoin() {
    this.#readForm();
    const last = this.#draft.coins.at(-1);
    if (last) last.nextCoinCount ??= 10;
    this.#draft.coins.push({ key: "", name: "", abbreviation: "", nextCoinCount: null, isNew: true });
    this.render();
  }

  static onDeleteCoin(event, target) {
    this.#readForm();
    const index = Number(target.closest("[data-index]").dataset.index);
    const [coin] = this.#draft.coins.splice(index, 1);
    const last = this.#draft.coins.at(-1);
    if (last) last.nextCoinCount = null;
    if (coin?.key === this.#draft.priceCoin) this.#draft.priceCoin = REQUIRED_COIN;
    this.render();
  }

  static onMoveCoin(event, target) {
    this.#readForm();
    const index = Number(target.closest("[data-index]").dataset.index);
    const other = index + Number(target.dataset.direction);
    const coins = this.#draft.coins;
    if (!coins[other]) return;
    [coins[index], coins[other]] = [coins[other], coins[index]];
    for (const coin of coins) coin.nextCoinCount ??= 10;
    coins.at(-1).nextCoinCount = null;
    this.render();
  }

  static onResetCoins() {
    const defaults = pf1Coins();
    const saved = new Set(this.#savedKeys);
    this.#draft = { coins: defaults.coins.map((coin) => ({ ...coin, isNew: !saved.has(coin.key) })), priceCoin: defaults.priceCoin };
    this.render();
  }

  static async onSubmit() {
    this.#readForm();
    const result = {
      coins: this.#draft.coins.map(({ key, name, abbreviation, nextCoinCount }) => ({ key, name, abbreviation, nextCoinCount })),
      priceCoin: this.#draft.priceCoin
    };
    const problems = coinProblems(result);
    if (problems.length) {
      for (const problem of problems) ui.notifications.error(problem.key, { format: problem.data ?? {} });
      return;
    }
    const keys = new Set(result.coins.map((coin) => coin.key));
    const removed = this.#savedKeys.filter((key) => !keys.has(key));
    if (!await convertRemovedCoins(removed, result.coins)) return;
    await game.settings.set(MODULE_ID, COINS_SETTING, result);
    await this.close();
    await foundry.applications.settings.SettingsConfig.reloadConfirm({ world: true });
  }
}
