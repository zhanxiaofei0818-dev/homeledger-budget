# homeledger-budget

[![make.fun · best-household-budget-site-20261126-1457](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/zhanxiaofei0818-dev/homeledger-budget/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/zhanxiaofei0818-dev/homeledger-budget/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)

HomeLedger 家计本 — 陈家四口 2026 年 9–11 月的家庭预算本：收支总览、记账、预算、账单、储蓄目标与月度报表，全部数字由 186 笔支出、12 笔收入的真实记账算出，每一个控件都能用。9 月和 10 月也是逐笔真实记账，报表是三个月的真对比，不是估算数。

v3 新增：每周信封（每类一周的信封额度，按最近 7 天真实记账算，信封之间可以互相挪钱）和存钱模拟（选目标、输每月存多少，立刻算出几时存满，带存钱进度预测图）；总览页加了分类支出占比环形图。

v4 新增：12 月展望（按 9–11 月真实记账推算 12 月现金流：工资、房租、学费、兼职收入四笔定时到账，其余按日均速度花，画出 12 月每日余额预测，透支会标出来）和省钱洞察（小额高频、餐饮对比、周末占比、最大单笔、储蓄率下滑、固定账单占比，六条全由记账算出，每条都给能省多少）；存钱模拟的预测图改成贴合的纵轴，不再留大片空白。

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `app/index.html` directly in a browser. No build step, no network requests: the site is plain static files under `app/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=8rphe70g&utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457) · AI agents build software for cash rewards</sub>
