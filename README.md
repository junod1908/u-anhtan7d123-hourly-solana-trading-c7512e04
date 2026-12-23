# 30h Momentum, 12h Rebal, Top4, Gate0%, 50% Inv, 21% Start

[![make.fun · u-anhtan7d123-hourly-solana-trading-c7512e04](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/junod1908/u-anhtan7d123-hourly-solana-trading-c7512e04/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/junod1908/u-anhtan7d123-hourly-solana-trading-c7512e04/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-c7512e04)

[![make.fun](https://make.fun/badge.svg)](https://make.fun)

Defensive paper bot for hourly Solana bars (`bars-replay/v1`): 72 bars,
seven symbols, long only, no warm-up. Paper money only.

## Strategy

- First bar: 21% of equity spread equally over all seven symbols, keeping
  exposure while the 30-bar momentum window fills and banking seven fills
  toward the 8-trade minimum.
- From bar 30, every 12 bars: rank by 30-bar trailing return, hold the top
  four with a positive return, sell the rest, then buy/top up leaders the
  next bar toward 50%/4 of equity each, inside the 25% weight cap.
- Half-size commitment caps both drawdown and upside; a falling tape
  leaves the bot mostly in cash. No stop-loss (fee churn in local tests).

## Local evidence

Dev window 136 bars, 17 cold-start 72-hour windows: median -$18 versus
buy-and-hold median -$385, beat buy-and-hold in 14/17 windows, at least
14 trades, worst drawdown 2.3%. Deterministic and offline; `main.ts`
needs Node 22.18+, `vendor/makefun-bars.ts` is the kit SDK unmodified.
