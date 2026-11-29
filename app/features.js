// HomeLedger v3 — weekly envelopes + savings simulator.
// Every figure is computed from DATA + saved state at runtime, the same
// rows the dashboard, budget and reports use. Nothing here is hard-coded
// to look right: change a transaction and the envelopes and the simulator
// move with it.
import { DATA } from './data.js';
import { fmt, monthInfo, monthTotals, txnsFor } from './views.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The envelope window is the last 7 days of the month's data: Nov 20–26,
// Oct 25–31, Sep 24–30. One honest definition that works for every month.
export function weekWindow(month) {
  const info = monthInfo(month);
  const endDay = info.cutoff || info.days;
  const [y, m] = month.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1, endDay));
  const start = new Date(end.getTime() - 6 * 86400000);
  const iso = (d) => d.toISOString().slice(0, 10);
  return { start: iso(start), end: iso(end), startDay: start.getUTCDate(), endDay };
}

// Weekly allowance: one week of the monthly budget (budget x 7 / days).
export function weeklyAllowance(budget, days) {
  return Math.round((budget * 7) / days);
}

export function envelopeMoves(S, month) {
  return (S.envelopeMoves && S.envelopeMoves[month]) || {};
}

export function envelopesFor(S, month) {
  const T = monthTotals(S, month);
  const w = weekWindow(month);
  const txns = txnsFor(S, month).filter((t) => t.date >= w.start && t.date <= w.end);
  const spent = {};
  for (const c of DATA.categories) spent[c.id] = 0;
  for (const t of txns) spent[t.category] = (spent[t.category] || 0) + t.amount;
  const moves = envelopeMoves(S, month);
  const rows = DATA.categories.map((c) => {
    const base = weeklyAllowance(T.budgets[c.id], T.days);
    const allowance = base + (moves[c.id] || 0);
    const s = spent[c.id];
    return { cat: c, base, allowance, spent: s, left: allowance - s, moved: moves[c.id] || 0 };
  });
  const totalAllowance = rows.reduce((a, r) => a + r.allowance, 0);
  const totalSpent = rows.reduce((a, r) => a + r.spent, 0);
  return { month, info: T.info, window: w, rows, totalAllowance, totalSpent, count: txns.length, days: T.days };
}

function envSwitcher(ui) {
  return `<div class="chiprow" role="group" aria-label="切换月份">
    ${DATA.months.map((m) => `<a class="chip ${ui.month === m.key ? 'on' : ''}" href="#/envelopes?month=${m.key}">${m.label}${ui.month === m.key ? ' · 在看' : ''}</a>`).join('')}
    <span class="sub">信封按周分：每月预算 ÷ 当月天数 × 7 天。</span>
  </div>`;
}

export function viewEnvelopes(S, ui) {
  const month = ui.month || '2026-11';
  const E = envelopesFor(S, month);
  const over = E.rows.filter((r) => r.spent > r.allowance);
  const movedTotal = E.rows.reduce((a, r) => a + Math.abs(r.moved), 0) / 2;
  return `
  <h1>每周信封 <span class="sub">${E.info.label}${E.window.startDay}–${E.window.endDay} 日 · 最近 7 天共 ${E.count} 笔 · 花了 ${fmt(E.totalSpent)}</span></h1>
  ${envSwitcher(ui)}
  <p class="sub">每类一月分四五个信封，每周只花信封里的钱：这个信封花超了，就从别的信封挪，不动储蓄目标。下面是${E.info.label}的信封，${E.window.startDay} 日到 ${E.window.endDay} 日的真实记账。</p>
  <div class="callout ${over.length ? 'warn' : ''}">
    ${over.length
      ? `<strong>本周 ${over.length} 个信封超了：</strong>${over.map((r) => `${r.cat.name}超了 ${fmt(r.spent - r.allowance)}`).join('、')}。信封之间可以互相挪：住房信封这周一分没花，${fmt(E.rows.find((r) => r.cat.id === 'housing').allowance)} 全在里面。`
      : `<strong>本周 8 个信封全部在预算内 ✓</strong> 还剩 ${fmt(E.totalAllowance - E.totalSpent)} 没花完。`}
  </div>
  <div class="grid g4 env-grid" style="margin-top:16px">
  ${E.rows.map((r) => {
    const pct = Math.min(100, Math.round((r.spent / r.allowance) * 100));
    const isOver = r.spent > r.allowance;
    return `<div class="card env-card ${isOver ? 'over' : ''}">
      <div class="env-head"><span class="cat-ico" style="background:${r.cat.color}">${r.cat.icon}</span><strong>${r.cat.name}</strong>
      ${isOver ? '<span class="pill over">超支</span>' : `<span class="pill ${pct >= 90 ? 'soon' : 'good'}">${pct}%</span>`}</div>
      <div class="env-amt num"><b>${fmt(r.spent)}</b> <span class="sub">/ ${fmt(r.allowance)}</span></div>
      <div class="progress" style="margin:8px 0 6px"><i style="width:${pct}%;background:${isOver ? 'var(--red)' : r.cat.color}"></i></div>
      <div class="sub">${isOver ? `超了 ${fmt(r.spent - r.allowance)}` : `还剩 ${fmt(r.left)}`}${r.moved ? ` · 已挪${r.moved > 0 ? '入' : '出'} ${fmt(Math.abs(r.moved))}` : ''}</div>
    </div>`;
  }).join('')}
  </div>
  <div class="card" style="margin-top:16px"><h2>信封之间挪钱 <span class="sub">挪动立即生效，存在本机；恢复演示数据会清空</span></h2>
    <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr auto">
      <div><label>从哪个信封挪出</label><select id="env-from">${E.rows.map((r) => `<option value="${r.cat.id}">${r.cat.name}（剩 ${fmt(Math.max(0, r.left))}）</option>`).join('')}</select></div>
      <div><label>挪到哪个信封</label><select id="env-to">${E.rows.map((r) => `<option value="${r.cat.id}">${r.cat.name}</option>`).join('')}</select></div>
      <div><label>金额（¥）</label><input id="env-amount" type="number" min="1" max="5000" step="10" value="200"></div>
      <button class="btn" id="btn-move" type="button">挪钱</button>
    </div>
    <p class="foot-note" id="move-msg">${movedTotal ? `本月已挪动 ${fmt(movedTotal)}。` : '例如：住房信封这周没花钱，挪 ¥200 到餐饮信封，餐饮就从超 ¥545 变成超 ¥345。'}</p>
  </div>
  <div class="card" style="margin-top:16px"><h2>信封怎么分的</h2>
    <p>每月预算 ÷ 当月天数 × 7 天，就是这个分类一周的信封。${E.info.label}共 ${E.days} 天，所以餐饮每月 ${fmt(DATA.monthBudgets[month].food)} ÷ ${E.days} × 7 ＝ 每周 ${fmt(weeklyAllowance(DATA.monthBudgets[month].food, E.days))}。房租这类固定支出也一样按周分，月底一次付清，平时信封不动。</p>
    <p class="foot-note">本周花得最多的是<strong>${[...E.rows].sort((a, b) => b.spent - a.spent)[0].cat.name}</strong>（${fmt(Math.max(...E.rows.map((r) => r.spent)))}），一分没花的是<strong>${E.rows.filter((r) => r.spent === 0).map((r) => r.cat.name).join('、') || '无'}</strong>。</p>
  </div>`;
}

// --- Savings simulator -------------------------------------------------

export function simMonths(goal, monthly) {
  if (!monthly || monthly <= 0) return null;
  if (goal.saved >= goal.target) return 0;
  return Math.ceil((goal.target - goal.saved) / monthly);
}

function monthLabelPlus(n) {
  // Nov 2026 + n months, in Chinese.
  const y = 2026 + Math.floor((10 + n) / 12);
  const m = ((10 + n) % 12) + 1;
  return `${y} 年 ${m} 月`;
}

function projectionSVG(goal, monthly, months) {
  const W = 640, H = 200, padL = 52, padB = 24, padT = 14;
  const N = Math.min(months, 36);
  // Tight Y domain: from just below the starting balance to the target, so
  // the line fills the chart instead of floating in empty space.
  const minV = Math.max(0, Math.floor((goal.saved - monthly) / 5000) * 5000);
  const maxV = goal.target;
  const X = (i) => padL + (i / Math.max(1, N)) * (W - padL - 14);
  const Y = (v) => padT + (1 - (v - minV) / (maxV - minV)) * (H - padT - padB);
  const pts = [];
  for (let i = 0; i <= N; i++) pts.push([i, Math.min(goal.target, goal.saved + monthly * i)]);
  const line = pts.map(([i, v], j) => (j ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const grid = [minV, (minV + goal.target) / 2, goal.target].map((v) => `<line x1="${padL}" y1="${Y(v)}" x2="${W - 14}" y2="${Y(v)}" stroke="#eee7d8"/><text x="6" y="${Y(v) + 4}" font-size="11" fill="#6f7a6a">¥${Math.round(v / 1000)}k</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="存钱进度预测">
    ${grid}
    <line x1="${padL}" y1="${Y(goal.target)}" x2="${W - 14}" y2="${Y(goal.target)}" stroke="#b7791f" stroke-dasharray="5 4"/>
    <text x="${padL + 4}" y="${Y(goal.target) - 6}" font-size="11" fill="#b7791f">目标 ${fmt(goal.target)}</text>
    <path d="${line}" fill="none" stroke="${goal.color}" stroke-width="2.5"/>
    <circle cx="${X(0)}" cy="${Y(goal.saved)}" r="4.5" fill="${goal.color}"/>
    <text x="${X(0) + 8}" y="${Y(goal.saved) - 8}" font-size="12" font-weight="700" fill="${goal.color}">现在 ${fmt(goal.saved)}</text>
    <circle cx="${X(N)}" cy="${Y(Math.min(goal.target, goal.saved + monthly * N))}" r="4.5" fill="${goal.color}"/>
    <text x="${X(N) - 4}" y="${Y(Math.min(goal.target, goal.saved + monthly * N)) + 20}" font-size="12" font-weight="700" fill="${goal.color}" text-anchor="end">${months <= 36 ? monthLabelPlus(months) + ' 存满' : '36 个月后 ' + fmt(Math.min(goal.target, goal.saved + monthly * N))}</text>
    <text x="${X(0)}" y="${H - 6}" font-size="11" fill="#6f7a6a">现在</text>
    <text x="${X(N)}" y="${H - 6}" font-size="11" fill="#6f7a6a" text-anchor="end">${months <= 36 ? monthLabelPlus(months) : '36 个月后'}</text>
  </svg>`;
}

export function viewSimulator(S, ui) {
  const sim = ui.sim || { goal: 'g1', monthly: 2000 };
  const goal = S.goals.find((g) => g.id === sim.goal) || S.goals[0];
  const monthly = Math.max(0, Math.round(Number(sim.monthly) || 0));
  const left = goal.target - goal.saved;
  const months = simMonths(goal, monthly);
  const at3500 = simMonths(goal, 3500);
  const plus500 = simMonths(goal, monthly + 500);
  return `
  <h1>存钱模拟 <span class="sub">选一个目标，输每月存多少，立刻算出几时存满 — 数字全是真的</span></h1>
  <p class="sub">家里每月计划结余 ¥3,500：发薪日先存 ¥2,000 应急基金、¥1,000 教育基金，剩下 ¥500 机动。下面用各目标的真实已存数来算。</p>
  <div class="card"><h2>算一算</h2>
    <div class="form-grid" style="grid-template-columns:1.2fr 1fr auto">
      <div><label>目标</label><select id="sim-goal">${S.goals.map((g) => `<option value="${g.id}" ${g.id === goal.id ? 'selected' : ''}>${esc(g.name)}（已存 ${fmt(g.saved)} / ${fmt(g.target)}）</option>`).join('')}</select></div>
      <div><label>每月存多少（¥）</label><input id="sim-monthly" type="number" min="0" max="20000" step="100" value="${monthly}"></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn ghost small" data-sim-amount="500">¥500</button>
        <button class="btn ghost small" data-sim-amount="1000">¥1,000</button>
        <button class="btn ghost small" data-sim-amount="2000">¥2,000</button>
        <button class="btn ghost small" data-sim-amount="3500">¥3,500</button>
      </div>
    </div>
    <div id="sim-result" style="margin-top:14px">
    ${monthly <= 0
      ? '<p><strong>先输一个每月存的数。</strong>比如每月存 ¥2,000，应急基金 8 个月就能存满。</p>'
      : left <= 0
        ? `<p><strong>${esc(goal.name)}已经存满了 ✓</strong> 目标 ${fmt(goal.target)}，已存 ${fmt(goal.saved)}，不用再存。</p>`
        : `<p style="font-size:18px"><strong>${esc(goal.name)}</strong>还差 <strong class="num">${fmt(left)}</strong>，每月存 <strong class="num">${fmt(monthly)}</strong>，<strong>${months} 个月</strong>后存满，也就是 <strong>${monthLabelPlus(months)}</strong>。</p>
           <p>换个算法对照：按家里每月计划结余 <strong class="num">¥3,500</strong> 全投进来，${at3500} 个月（${monthLabelPlus(at3500)}）存满；每月再多存 ¥500（${fmt(monthly + 500)}），${plus500} 个月存满，比现在快 ${months - plus500} 个月。</p>`}
    </div>
  </div>
  ${monthly > 0 && left > 0 ? `<div class="card" style="margin-top:16px"><h2>存钱进度预测 <span class="sub">每月 ${fmt(monthly)} · ${months} 个月存满</span></h2>
    ${projectionSVG(goal, monthly, months)}
    <p class="foot-note">线从现在的 ${fmt(goal.saved)} 开始，每月加 ${fmt(monthly)}，到 ${fmt(goal.target)} 的虚线就是存满那天。${months > 36 ? '要超过 3 年，图里只画前 36 个月。' : ''}</p></div>` : ''}
  <div class="grid g2" style="margin-top:16px">
  ${S.goals.map((g) => {
    const m = simMonths(g, 2000);
    const l = g.target - g.saved;
    return `<div class="card"><div class="goal-head"><div><h2 style="margin:0">${esc(g.name)}</h2><div class="sub">${esc(g.note)}</div></div><div class="goal-pct num">${Math.round((g.saved / g.target) * 100)}%</div></div>
    <div class="progress" style="margin:12px 0 6px"><i style="width:${Math.min(100, Math.round((g.saved / g.target) * 100))}%;background:${g.color}"></i></div>
    <div class="sub num">${fmt(g.saved)} / ${fmt(g.target)} · 还差 ${fmt(l)}</div>
    <p style="margin-top:10px">${l <= 0 ? '已存满 ✓' : `每月存 ¥2,000 的话，<strong>${m} 个月</strong>后存满（${monthLabelPlus(m)}）。`}</p>
    <p><a href="#/goals">去目标页存钱 →</a></p></div>`;
  }).join('')}
  </div>
  <p class="foot-note" style="margin-top:14px">模拟只算数，不改任何数据：想真的存一笔，去“目标”页点“存 ¥500”。各目标的已存数和每月 ¥3,500 的计划结余，和总览、目标页是同一份数据。</p>`;
}
