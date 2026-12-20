import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 指标：一条命令，一组预置。API 给按日序列和维度；API 不可用时回退到控制台三个页面。
import { Tab } from '../lib/cdp.mjs';
import { queryMetrics, isUnavailable } from '../lib/api.mjs';
import { ensureItem } from '../lib/items.mjs';
import { readInstalls, readImpressions, readUsers } from '../lib/cdp-metrics.mjs';

const PRESETS = {
  core: ['installs', 'uninstalls', 'users-7d', 'impressions', 'page-views'],
  installs: ['installs', 'uninstalls'],
  impressions: ['page-views', 'impressions'],
  users: ['users', 'users-7d'],
};
const ADDITIVE = new Set(['installs', 'uninstalls', 'impressions', 'page-views']);
const KEY = {
  installs: 'installs', uninstalls: 'uninstalls', impressions: 'impressions',
  'page-views': 'pageViews', 'users-7d': 'users7d', users: 'users', 'installs-7d': 'installs7d',
};

const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function viaApi(item, metrics, args) {
  return queryMetrics(item.id, { metrics, from: args.from, to: args.to, dimension: args.dimension });
}

async function cdpFallback(item, metrics) {
  const tab = await Tab.open();
  try {
    const out = { id: item.id, name: item.name, channel: 'cdp' };
    if (metrics.some(m => m === 'installs' || m === 'uninstalls')) Object.assign(out, await readInstalls(tab, item.id));
    if (metrics.some(m => m === 'impressions' || m === 'page-views')) Object.assign(out, await readImpressions(tab, item.id));
    if (metrics.some(m => m === 'users' || m === 'users-7d')) Object.assign(out, await readUsers(tab, item.id));
    return out;
  } finally {
    await tab.close();
  }
}

export async function run(args) {
  try {
    const item = await (async () => {
      // API 只需要 ID，优先用缓存；缓存没有才开浏览器拿一次
      try { return (await import('../lib/registry.mjs')).resolve(args.item); }
      catch (e) {
        if (!/本地没有条目缓存|缓存里没有/.test(e.message)) throw e;
        const tab = await Tab.open();
        try { return await ensureItem(tab, args.item); } finally { await tab.close(); }
      }
    })();

    const set = String(args.set || 'core');
    const metrics = args.metrics ? String(args.metrics).split(',').map(s => s.trim()).filter(Boolean) : PRESETS[set];
    if (!metrics) {
      adapterOutput.error(`--set 只能是 ${Object.keys(PRESETS).join(' / ')}，或用 --metrics 直接列指标`);
      return 1;
    }

    if (args.channel === 'cdp') {
      adapterOutput.log(JSON.stringify({ ...(await cdpFallback(item, metrics)), set, note: '控制台只给默认区间（过去 30 天）的汇总，没有日序列与维度' }, null, 1));
      return 0;
    }

    const to = args.to || fmt(new Date());
    let from = args.from;
    if (!from) {
      const d = new Date(to + 'T00:00:00');
      d.setDate(d.getDate() - (Number(args.days || 30) - 1));
      from = fmt(d);
    }

    const page = await viaApi(item, metrics, { ...args, from, to });
    const rows = page.metricRows || [];
    const totals = {};
    const latest = {};
    // 没有明细行时，加和类指标保持 null，并显式说明，不替平台补 0
    for (const m of metrics.filter(x => ADDITIVE.has(x))) totals[KEY[m] || m] = null;
    // 日序列可能按日期倒序返回，非加和类指标必须取「最新一天」的值，不能取最后遍历到的那行
    const dateOf = r => (r.date ? `${r.date.year}-${pad(r.date.month)}-${pad(r.date.day)}` : '');
    const newest = rows.reduce((m, r) => (dateOf(r) > m ? dateOf(r) : m), '');
    for (const r of rows) {
      const d = dateOf(r);
      for (const v of r.metricValues || []) {
        const n = Number(v.value ?? 0);
        if (ADDITIVE.has(v.metric)) totals[KEY[v.metric] || v.metric] = (totals[KEY[v.metric] || v.metric] || 0) + n;
        if (d === newest) latest[v.metric] = n;
      }
    }
    for (const m of metrics.filter(x => !ADDITIVE.has(x))) totals[KEY[m] || m] = latest[m] ?? null;

    adapterOutput.log(JSON.stringify({
      id: item.id,
      name: item.name,
      channel: 'api',
      set,
      range: { from, to },
      dimension: args.dimension || null,
      totals,
      nonAdditive: metrics.filter(m => !ADDITIVE.has(m)).map(m => KEY[m] || m),
      rows: rows.length,
      note: rows.length ? null : 'API 在该区间没有返回明细行：可能确实为零，也可能区间内未产生数据；需要交叉核对时用 --channel cdp 看控制台汇总。',
      daily: rows.map(r => ({
        date: r.date ? `${r.date.year}-${pad(r.date.month)}-${pad(r.date.day)}` : null,
        dims: r.dimensionValues || [],
        values: Object.fromEntries((r.metricValues || []).map(v => [KEY[v.metric] || v.metric, Number(v.value ?? 0)])),
      })),
      source: 'chromewebstore/v2:queryMetrics',
    }, null, 1));
    return 0;
  } catch (e) {
    if (!isUnavailable(e)) {
      adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
      return 1;
    }
    try {
      const item = await (async () => {
        const tab = await Tab.open();
        try { return await ensureItem(tab, args.item); } finally { await tab.close(); }
      })();
      const set = String(args.set || 'core');
      const metrics = args.metrics ? String(args.metrics).split(',') : PRESETS[set];
      adapterOutput.error(`API 不可用（${e.code || e.message}），已回退控制台；只给汇总，没有日序列。`);
      adapterOutput.log(JSON.stringify({ ...(await cdpFallback(item, metrics)), set, channel: 'cdp' }, null, 1));
      return 0;
    } catch (e2) {
      adapterOutput.error('API 与控制台都失败：' + e2.message);
      return 1;
    }
  }
}
