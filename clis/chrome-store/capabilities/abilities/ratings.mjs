import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 评分：API 给平均分与星级分布；不可用时读控制台评分页（只有汇总与明细行）。
import { Tab } from '../lib/cdp.mjs';
import { urls, waitText, rangeOf } from '../lib/console.mjs';
import { ratingSummary, isUnavailable } from '../lib/api.mjs';
import { ensureItem } from '../lib/items.mjs';

export async function run(args) {
  try {
    if (args.channel !== 'cdp') {
      const { resolve } = await import('../lib/registry.mjs');
      const item = resolve(args.item);
      const r = await ratingSummary(item.id);
      const num = v => (v != null ? Number(v) : null);
      adapterOutput.log(JSON.stringify({
        id: item.id,
        name: item.name,
        channel: 'api',
        rating: r.rating ?? null,
        count: num(r.ratingCount),
        withText: num(r.nonEmptyReviewCount),
        stars: {
          1: num(r.oneStarRatingCount), 2: num(r.twoStarRatingCount), 3: num(r.threeStarRatingCount),
          4: num(r.fourStarRatingCount), 5: num(r.fiveStarRatingCount),
        },
        note: r.rating == null ? 'API 未返回评分数据（该条目暂无评分）' : null,
        source: 'chromewebstore/v2:getRatingSummary',
      }, null, 1));
      return 0;
    }
    throw Object.assign(new Error('按 --channel cdp 指定'), { code: 'FORCE_CDP' });
  } catch (e) {
    if (!isUnavailable(e) && e.code !== 'FORCE_CDP' && !/本地没有条目缓存|缓存里没有/.test(e.message || '')) {
      adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
      return 1;
    }
    const tab = await Tab.open();
    try {
      const item = await ensureItem(tab, args.item);
      await tab.go(urls.ratings(item.id));
      const text = await waitText(tab, { must: ['评分', '日期范围'] });
      const rows = await tab.eval(`(() => [...document.querySelectorAll('tr, [role=row]')]
        .map(r => [...r.querySelectorAll('td, [role=gridcell], [role=cell]')].map(c => (c.innerText || '').trim().replace(/\\s+/g, ' ')))
        .filter(c => c.length >= 3))()`);
      const avg = (text.match(/平均(?:评分|星级)\s*([\d.]+)/) || [])[1];
      adapterOutput.log(JSON.stringify({
        id: item.id,
        name: item.name,
        channel: 'cdp',
        rating: avg ? Number(avg) : null,
        count: rows.length,
        rows: rows.slice(0, 50),
        range: rangeOf(text),
        note: rows.length ? null : '控制台评分页当前没有明细行（该条目暂无评分/评论）',
        source: 'devconsole/ratings',
      }, null, 1));
      return 0;
    } catch (e2) {
      adapterOutput.error('读取失败：' + e2.message);
      await tab.dump('ratings-fail', e2);
      return 1;
    } finally {
      await tab.close();
    }
  }
}
