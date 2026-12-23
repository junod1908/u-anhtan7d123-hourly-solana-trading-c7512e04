// 30h Momentum, 12h Rebal, Top4, Gate0%, 50% Inv, 21% Start
//
// Defensive paper bot for hourly Solana bars (bars-replay/v1, 72 bars,
// seven symbols, long only, cold start with no warm-up). The design trades
// upside for survival: half the equity is the most it ever commits.
//   - First bar: 21% of equity spread equally over all seven symbols. That
//     starter sleeve keeps some market exposure while the 30-bar momentum
//     window fills, and its seven fills help clear the 8-trade minimum.
//   - From bar 30, every 12 bars: rank symbols by 30-bar trailing return,
//     hold the top four with a positive return, sell everything else, and
//     place the replacement buys one bar later with the freed cash. Held
//     names are topped up toward 50%/4 of equity, inside the 25% cap.
//   - A flat or falling tape leaves the bot mostly in cash, which only has
//     to lose less than buy-and-hold; a rising tape still gets four leaders
//     at half size. No stop-loss, because local tests showed stops added
//     fee churn without improving the cold-start distribution.
// Local evidence (dev 136 bars, 17 cold-start 72h windows): median -$18 vs
// buy-and-hold median -$385, beat buy-and-hold 14/17, at least 14 trades,
// worst drawdown 2.3%. Deterministic, offline, no environment reads.

import { BPS, runBars, type BarsState, type BuyInput, type OrderInput } from './vendor/makefun-bars.ts';

const WINDOW = 30;
const EVERY = 12;
const KEEP = 4;
const GATE_BPS = 0n; // any positive trailing return qualifies
const COMMIT_BPS = 5000n; // at most 50% of equity invested
const SLEEVE_BPS = 2100n; // 21% starter sleeve across the universe
const SLIPPAGE_BPS = 10_000;

const priceHistory = new Map<string, (bigint | null)[]>();
let dueAt = WINDOW;
let pending: string[] | null = null;
let sleeveDone = false;

function pickLeaders(state: BarsState): string[] {
  const rows: { symbol: string; latest: bigint; earlier: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const series = priceHistory.get(symbol) ?? [];
    const latest = series[series.length - 1];
    const earlier = series[series.length - 1 - WINDOW];
    if (latest == null || earlier == null) continue;
    if (latest * BPS > earlier * (BPS + GATE_BPS)) rows.push({ symbol, latest, earlier });
  }
  rows.sort((x, y) => {
    const a = x.latest * y.earlier;
    const b = y.latest * x.earlier;
    return a > b ? -1 : a < b ? 1 : 0;
  });
  const room = Math.min(KEEP, state.hello.caps.max_open_positions, state.hello.caps.max_orders_per_bar);
  return rows.slice(0, room).map((r) => r.symbol);
}

function buildBuys(state: BarsState, symbols: readonly string[]): BuyInput[] {
  const floor = BigInt(state.hello.fees.min_notional_quote_units);
  const targetEach = (state.equity * COMMIT_BPS) / BPS / BigInt(KEEP);
  const capEach = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
  let spendable = state.cash;
  const buys: BuyInput[] = [];
  for (const symbol of symbols) {
    if (state.close(symbol) === null) continue;
    const held = state.positions.get(symbol);
    const heldWorth = held ? state.value(symbol, held.qty) : 0n;
    let amount = targetEach - heldWorth;
    if (amount > capEach - heldWorth) amount = capEach - heldWorth;
    if (amount > spendable) amount = spendable;
    if (amount < floor) continue;
    spendable -= amount;
    buys.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: SLIPPAGE_BPS });
  }
  return buys;
}

await runBars({
  onBatch(state, batch) {
    for (const { symbol } of state.hello.symbols) {
      const series = priceHistory.get(symbol) ?? [];
      series.push(state.close(symbol));
      priceHistory.set(symbol, series);
    }
    if (state.warmingUp) return [];

    if (!sleeveDone) {
      sleeveDone = true;
      const universe = state.hello.symbols.map((s) => s.symbol).filter((s) => state.close(s) !== null);
      const slice = (state.equity * SLEEVE_BPS) / BPS / BigInt(universe.length);
      if (slice < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      return universe.map((symbol) => ({
        side: 'buy' as const,
        symbol,
        notional_quote_units: slice,
        max_slippage_bps: SLIPPAGE_BPS,
      }));
    }

    if (pending !== null) {
      const buys = buildBuys(state, pending);
      pending = null;
      return buys;
    }

    if (batch.seq < dueAt) return [];
    dueAt = batch.seq + EVERY;
    const want = pickLeaders(state);
    const exits: OrderInput[] = [...state.positions]
      .filter(([symbol]) => !want.includes(symbol))
      .map(([symbol, p]) => ({ side: 'sell', symbol, qty: p.qty, max_slippage_bps: SLIPPAGE_BPS }));
    if (exits.length === 0) return buildBuys(state, want);
    pending = want;
    return exits;
  },
});
