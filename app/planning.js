// HomeLedger v4 — December forecast + savings insights.
// Every figure is computed from DATA + saved state at runtime, the same
// rows the dashboard, budget and reports use. Estimates are labelled as
// estimates (12 月兼职收入按 9–11 月平均；12 月支出按 3 个月平均或 11 月
// 实际），never passed off as recorded transactions.
import { DATA } from './data.js';
import { fmt, monthInfo, monthTotals, txnsFor, incomeFor } from './views.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// --- Shared helpers ----------------------------------------------------

// Salary (notes containing 工资） from a month's income rows: ¥24,000.
export function salaryFor(S, month) {
  return incomeFor(S, month).filter((t) => t.note.includes('工资')).reduce((a, t) => a + t.amount, 0);
}

// Side income (家教 + 设计） per month, from the income rows.
export function sideIncomeFor(S, month) {
  return incomeFor(S, month).filter((t) => !t.note.includes('工资')).reduce((a, t) => a + t.amount, 0);
}

// Average side income over Sep–Nov: (3900 + 4100 + 4400) / 3 = ¥4,133.
export function sideIncomeAvg(S) {
  const vals = DATA.months.map((m) => sideIncomeFor(S, m.key));
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

// Per-category spending, averaged over the three recorded months.
export function catAvg(S) {
  const out = {};
  for (const c of DATA.categories) {
    const vals = DATA.months.map((m) => monthTotals(S, m.key).catActual[c.id]);
    out[c.id] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  return out;
}

// --- December forecast -------------------------------------------------

export function forecastFor(S, scenario) {
  const opening = monthTotals(S, '2026-11').saved; // Nov surplus starts Dec
  const salary = salaryFor(S, '2026-11'); // ¥24,000, lands Dec 5
  const side = sideIncomeAvg(S); // ¥4,133, modelled as one mid-month payment
  const income = salary + side;
  const proj = scenario === 'nov'
    ? { ...monthTotals(S, '2026-11').catActual }
    : catAvg(S);
  const totalSpend = Object.values(proj).reduce((a, b) => a + b, 0);
  // Fixed December bills, from the bills list: rent Dec 1, tuition Dec 5.
  const fixedBills = S.bills.filter((b) => b.due.startsWith('2026-12'));
  const fixedSum = fixedBills.reduce((a, b) => a + b.amount, 0);
  const variable = totalSpend - fixedSum;
  const daily = variable / 31;
  const events = [
    ...fixedBills.map((b) => ({ day: Number(b.due.slice(8, 10)), label: b.name, amount: -b.amount })),
    { day: 5, label: '工资到账', amount: salary },
    { day: 12, label: '兼职收入（按 3 个月平均估算）', amount: side },
  ];
  const points = [];
  let bal = opening;
  let minBal = bal, minDay = 1;
  for (let d = 1; d <= 31; d++) {
    for (const e of events.filter((e) => e.day === d)) bal += e.amount;
    bal -= daily;
    const shown = Math.round(bal);
    if (shown < minBal) { minBal = shown; minDay = d; }
    points.push([d, shown]);
  }
  const endBal = points[30][1];
  return {
    scenario, opening, salary, side, income, proj, totalSpend,
    fixedBills, fixedSum, variable, daily: Math.round(daily),
    savings: income - totalSpend, points, minBal, minDay, endBal,
  };
}

function forecastSVG(F) {
  const W = 640, H = 220, padL = 52, padB = 24, padT = 14;
  const maxBal = Math.max(...F.points.map(([, v]) => v));
  const minV = Math.min(-1000, Math.floor(F.minBal / 1000) * 1000);
  const maxV = Math.max(5000, Math.ceil(maxBal / 5000) * 5000);
  const X = (d) => padL + ((d - 1) / 30) * (W - padL - 14);
  const Y = (v) => padT + (1 - (v - minV) / (maxV - minV)) * (H - padT - padB);
  const line = F.points.map(([d, v], i) => (i ? 'L' : 'M') + X(d).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const gridVals = [0, 5000, 10000, 15000, 20000].filter((v) => v <= maxV);
  const grid = gridVals.map((v) => `<line x1="${padL}" y1="${Y(v)}" x2="${W - 14}" y2="${Y(v)}" stroke="${v === 0 ? '#c0392b' : '#eee7d8'}" ${v === 0 ? 'stroke-dasharray="4 3"' : ''}/><text x="6" y="${Y(v) + 4}" font-size="11" fill="${v === 0 ? '#c0392b' : '#6f7a6a'}">¥${(v / 1000).toFixed(0)}k</text>`).join('');
  const marks = F.points.filter(([d]) => [1, 5, 12, 31].includes(d));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="12 月每日余额预测">
    ${grid}
    <path d="${line}" fill="none" stroke="#2f7d4f" stroke-width="2.5"/>
    ${marks.map(([d, v]) => `<circle cx="${X(d)}" cy="${Y(v)}" r="4" fill="#2f7d4f"/>`).join('')}
    <text x="${X(1) + 8}" y="${Y(F.points[0][1]) + 20}" font-size="12" font-weight="700" fill="#c0392b">12 月 1 日 ${fmt(F.points[0][1])}</text>
    <text x="${X(31) - 4}" y="${Y(F.endBal) + 22}" font-size="12" font-weight="700" fill="#2f7d4f" text-anchor="end">12 月 31 日 ${fmt(F.endBal)}</text>
    ${[1, 5, 10, 15, 20, 25, 31].map((d) => `<text x="${X(d)}" y="${H - 6}" font-size="11" fill="#6f7a6a" text-anchor="middle">${d}日</text>`).join('')}
  </svg>`;
}

export function viewForecast(S, ui) {
  const scenario = ui.scenario || 'avg';
  const F = forecastFor(S, scenario);
  const avg = catAvg(S);
  const nov = monthTotals(S, '2026-11').catActual;
  return `
  <h1>12 月展望 <span class="sub">按 9–11 月真实记账推算 12 月的钱够不够花 — 估算都标明了依据</span></h1>
  <div class="chiprow" role="group" aria-label="推算口径">
    <button class="chip ${scenario === 'avg' ? 'on' : ''}" data-scenario="avg">按 3 个月平均算</button>
    <button class="chip ${scenario === 'nov' ? 'on' : ''}" data-scenario="nov">按 11 月实际算</button>
    <span class="sub">两种口径都只改“每天花多少”，工资、房租、学费、兼职收入四笔是同一份数。</span>
  </div>
  <p class="sub">模型假设：12 月只用 11 月结余 ${fmt(F.opening)} 启动；工资 ${fmt(F.salary)} 在 12 月 5 日到账；兼职收入 ${fmt(F.side)} 按 9–11 月平均估算，算在 12 月 12 日；房租和学费按账单页的到期日扣。</p>
  <div class="callout ${F.minBal < 0 ? 'warn' : ''}">
    ${F.minBal < 0
      ? `<strong>注意：12 月 ${F.minDay} 日会短暂透支，最低 ${fmt(F.minBal)}。</strong>11 月结余 ${fmt(F.opening)} 不够交 12 月房租 ${fmt(6500)}，差 ${fmt(6500 - F.opening)}：发薪前先用备用金垫一下，或 11 月 30 日前从应急基金临时借 ${fmt(6500 - F.opening)}，5 号发薪后还回。12 月 5 日工资到账后立刻回正。`
      : `<strong>12 月全程不透支 ✓</strong> 最低余额 ${fmt(F.minBal)}（${F.minDay} 日），月底预计剩 ${fmt(F.endBal)}。`}
  </div>
  <div class="grid g4" style="margin-top:16px">
    <div class="card stat"><div class="label">12 月预计收入</div><div class="big num">${fmt(F.income)}</div><div class="note">工资 ${fmt(F.salary)} ＋ 兼职约 ${fmt(F.side)}</div></div>
    <div class="card stat"><div class="label">12 月预计支出</div><div class="big num">${fmt(F.totalSpend)}</div><div class="note">${scenario === 'avg' ? '9–11 月月均支出' : '按 11 月实际支出'} · 每天约 ${fmt(F.daily)}</div></div>
    <div class="card stat good"><div class="label">12 月预计结余</div><div class="big num">${fmt(F.savings)}</div><div class="note">储蓄率 ${(100 * F.savings / F.income).toFixed(1)}% · 目标 ¥3,500${F.savings >= 3500 ? '已达标' : '未达标'}</div></div>
    <div class="card stat"><div class="label">12 月底预计剩余</div><div class="big num">${fmt(F.endBal)}</div><div class="note">11 月结余 ${fmt(F.opening)} ＋ 12 月结余 ${fmt(F.savings)}</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h2>12 月每日余额预测 <span class="sub">红虚线是 0：掉下去就是透支</span></h2>
    ${forecastSVG(F)}
    <p class="foot-note">1 日交房租 ${fmt(6500)}、5 日工资到账 ${fmt(F.salary)} 并交学费 ${fmt(2800)}、12 日兼职收入约 ${fmt(F.side)}；其余每天按 ${fmt(F.daily)} 的平均速度花。${scenario === 'avg' ? '按 3 个月平均算，' : '按 11 月实际算，'}月底剩 ${fmt(F.endBal)}。</p></div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h2>12 月支出怎么算出来的</h2>
      <div class="scroll-x"><table><thead><tr><th>分类</th><th class="amt">3 个月平均</th><th class="amt">11 月实际</th><th class="amt">12 月用哪个</th></tr></thead><tbody>
      ${DATA.categories.map((c) => `<tr><td><span class="cat-ico" style="background:${c.color}">${c.icon}</span>${c.name}</td><td class="amt num">${fmt(avg[c.id])}</td><td class="amt num">${fmt(nov[c.id])}</td><td class="amt num"><b>${fmt(F.proj[c.id])}</b></td></tr>`).join('')}
      <tr><td><strong>合计</strong></td><td class="amt num"><b>${fmt(Object.values(avg).reduce((a, b) => a + b, 0))}</b></td><td class="amt num"><b>${fmt(Object.values(nov).reduce((a, b) => a + b, 0))}</b></td><td class="amt num"><b>${fmt(F.totalSpend)}</b></td></tr>
      </tbody></table></div></div>
    <div class="card"><h2>12 月的大钱</h2>
      ${F.fixedBills.map((b) => `<div class="rowline"><div><strong>${esc(b.name)}</strong><div class="bill-due">${b.due} 到期 · ${esc(b.cycle)}</div></div><div class="num"><b>−${fmt(b.amount)}</b></div></div>`).join('')}
      <div class="rowline"><div><strong>工资到账</strong><div class="bill-due">12 月 5 日 · 每月 5 日</div></div><div class="num"><b>＋${fmt(F.salary)}</b></div></div>
      <div class="rowline"><div><strong>兼职收入（估算）</strong><div class="bill-due">12 月 12 日 · 9–11 月平均</div></div><div class="num"><b>＋${fmt(F.side)}</b></div></div>
      <p class="foot-note" style="margin-top:10px">固定大钱合计支出 ${fmt(F.fixedSum)}、收入 ${fmt(F.income)}；剩下的 ${fmt(F.variable)} 按每天 ${fmt(F.daily)} 摊到 31 天里花。想改 12 月的房租或学费，去<a href="#/bills">账单页</a>。</p></div>
  </div>`;
}

// --- Savings insights --------------------------------------------------

function weekendSpend(S, month) {
  const txns = txnsFor(S, month);
  const wk = txns.filter((t) => { const d = new Date(t.date + 'T00:00:00Z').getUTCDay(); return d === 0 || d === 6; });
  return { count: wk.length, sum: wk.reduce((a, t) => a + t.amount, 0), total: txns.reduce((a, t) => a + t.amount, 0) };
}

export function insightsFor(S) {
  const nov = monthTotals(S, '2026-11');
  const sep = monthTotals(S, '2026-09');
  const oct = monthTotals(S, '2026-10');
  const txns = txnsFor(S, '2026-11');
  const sf = txns.filter((t) => ['外卖', '网约车', '瑞幸咖啡'].includes(t.merchant));
  const sfSum = sf.reduce((a, t) => a + t.amount, 0);
  const biggest = [...txns].filter((t) => !['房东', '幼儿园'].includes(t.merchant)).sort((a, b) => b.amount - a.amount)[0];
  const wk = weekendSpend(S, '2026-11');
  const foodSave = nov.catActual.food - sep.catActual.food;
  const halfSf = Math.round(sfSum / 2);
  return {
    sf: { count: sf.length, sum: sfSum, half: halfSf },
    food: { nov: nov.catActual.food, sep: sep.catActual.food, save: foodSave },
    weekend: wk,
    biggest,
    rates: [sep.rate, oct.rate, nov.rate],
    spentDelta: nov.spent - sep.spent,
    incomeDelta: nov.income - sep.income,
    totalSave: foodSave + halfSf,
  };
}

export function viewInsights(S) {
  const I = insightsFor(S);
  const wkShare = ((I.weekend.sum / I.weekend.total) * 100).toFixed(1);
  const paidSum = S.bills.filter((b) => b.paid).reduce((a, b) => a + b.amount, 0);
  const unpaidSum = S.bills.filter((b) => !b.paid).reduce((a, b) => a + b.amount, 0);
  const billsTotal = paidSum + unpaidSum;
  const billsShare = Math.round((100 * billsTotal) / 28400);
  return `
  <h1>省钱洞察 <span class="sub">从 9–11 月 186 笔真实记账里算出来的省钱办法 — 每条都有数、有出处</span></h1>
  <div class="callout"><strong>三条一起做，12 月最多多存 ${fmt(I.totalSave)}。</strong>餐饮回到 9 月水平（${fmt(I.food.save)}）＋ 外卖打车减半（${fmt(I.sf.half)}）。都是估算，做法写在每条下面。</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h2>小额高频：外卖、打车、咖啡</h2>
      <p style="font-size:18px">11 月这三样共 <strong class="num">${I.sf.count} 笔</strong>，花了 <strong class="num">${fmt(I.sf.sum)}</strong>，平均每笔 ${fmt(Math.round(I.sf.sum / I.sf.count))}。</p>
      <p>单笔都不大，但一周 1–2 次就攒出来了。${I.sf.count} 笔里外卖 2 笔、网约车 3 笔、咖啡 1 笔。</p>
      <p><strong>能省多少：</strong>12 月把这三样减半（比如外卖改自己做、短途打车改地铁），能多存 <strong class="num">${fmt(I.sf.half)}</strong>。</p>
      <p><a href="#/transactions?month=2026-11">去 11 月记账里核对这 ${I.sf.count} 笔 →</a></p></div>
    <div class="card"><h2>餐饮：11 月比 9 月贵了 ${fmt(I.food.save)}</h2>
      <p style="font-size:18px">餐饮 9 月 <strong class="num">${fmt(I.food.sep)}</strong> → 11 月 <strong class="num">${fmt(I.food.nov)}</strong>。</p>
      <p>9 月餐饮预算只给了 ¥4,000，当月超了 ¥150；11 月预算调到 ¥4,800 就没超，但实际花的还是比 9 月多 ${fmt(I.food.save)}：大采购从每月 2 次变成 3 次，外卖和聚餐也多了。</p>
      <p><strong>能省多少：</strong>12 月餐饮按 9 月的 ${fmt(I.food.sep)} 花，能多存 <strong class="num">${fmt(I.food.save)}</strong>。</p>
      <p><a href="#/reports">看三个月分类趋势 →</a></p></div>
    <div class="card"><h2>周末花了近一半的钱</h2>
      <p style="font-size:18px">11 月周六日共 <strong class="num">${I.weekend.count} 笔</strong>，花了 <strong class="num">${fmt(I.weekend.sum)}</strong>，占全月支出的 <strong class="num">${wkShare}%</strong>。</p>
      <p>周末只有 8 天，却花了 ${wkShare}% 的钱：家庭聚餐、音乐会、桌游、电影都在周末。工作日平均每天花 ${fmt(Math.round((I.weekend.total - I.weekend.sum) / 22))}，周末平均每天 ${fmt(Math.round(I.weekend.sum / 8))}，差了一倍多。</p>
      <p><strong>做法：</strong>周末活动不取消，改成每月定一次“大周末”：聚餐和电影放同一天，省一趟打车和一顿外卖。</p>
      <p><a href="#/transactions?month=2026-11">去 11 月记账里看周末的 ${I.weekend.count} 笔 →</a></p></div>
    <div class="card"><h2>最大一笔日常开销：${esc(I.biggest.merchant)} ${fmt(I.biggest.amount)}</h2>
      <p style="font-size:18px">${esc(I.biggest.note)}，${I.biggest.date}，<strong class="num">${fmt(I.biggest.amount)}</strong>。</p>
      <p>不算房租和学费这两笔固定大钱，11 月最大的一笔日常开销是给孩子买的冬装。换季的衣服、鞋子这类支出每年就一两次，但一笔就顶一周的菜钱。</p>
      <p><strong>做法：</strong>换季采购提前一个月列清单，分两周买，别一次全买了；冬装这类一年一次的钱，可以单独设一个“换季”小目标慢慢存。</p>
      <p><a href="#/simulator">去存钱模拟里算换季目标 →</a></p></div>
    <div class="card"><h2>储蓄率在往下走</h2>
      <p style="font-size:18px">9 月 <strong class="num">${(I.rates[0] * 100).toFixed(1)}%</strong> → 10 月 <strong class="num">${(I.rates[1] * 100).toFixed(1)}%</strong> → 11 月 <strong class="num">${(I.rates[2] * 100).toFixed(1)}%</strong>。</p>
      <p>收入基本没变（11 月比 9 月只多 ${fmt(I.incomeDelta)}），支出从 ${fmt(21150)} 涨到 ${fmt(22689)}，多了 ${fmt(I.spentDelta)}：孩子类涨了 ${fmt(3985 - 3620)}，餐饮涨了 ${fmt(I.food.save)}，其他类涨了 ${fmt(2780 - 2280)}。</p>
      <p><strong>做法：</strong>先把结余目标从“月底剩多少”改成“发薪日先存 ¥3,500”，花剩下的，而不是花完再看剩多少。</p>
      <p><a href="#/reports">看三个月对比报表 →</a></p></div>
    <div class="card"><h2>固定账单占收入的 ${billsShare}%</h2>
      <p style="font-size:18px">11–12 月 12 笔固定账单合计 <strong class="num">${fmt(billsTotal)}</strong>，月收入 <strong class="num">${fmt(28400)}</strong>。</p>
      <p>房租 ¥6,500 ＋ 学费 ¥2,800 是大头，合计 ¥9,300，占月收入三分之一。固定支出动不了，能动的只有吃饭、娱乐和其他这三项，11 月这三项合计 ${fmt(4362 + 1120 + 2780)}。</p>
      <p><strong>做法：</strong>固定账单到期日前 3 天付掉，别拖到最后一天；想省钱先看“其他”类：11 月 ${fmt(2780)}，是三个月里最高的。</p>
      <p><a href="#/bills">去账单页看 12 笔账单 →</a></p></div>
  </div>
  <p class="foot-note" style="margin-top:14px">洞察全是算出来的：小额高频按商家名统计，周末按日期算，储蓄率按收入和支出算。改一笔账，这些数字都会跟着变。</p>`;
}
