import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 审核与发布状态：API 优先，不可用时读控制台状态页。
import { Tab } from '../lib/cdp.mjs';
import { urls, waitText } from '../lib/console.mjs';
import { fetchStatus, isUnavailable } from '../lib/api.mjs';
import { ensureItem } from '../lib/items.mjs';

const brief = s => s ? { state: s.state, channels: s.distributionChannels || null } : null;

export async function run(args) {
  try {
    if (args.channel !== 'cdp') {
      const { resolve } = await import('../lib/registry.mjs');
      const item = resolve(args.item);
      const r = await fetchStatus(item.id);
      adapterOutput.log(JSON.stringify({
        id: r.itemId || item.id,
        name: item.name,
        channel: 'api',
        state: r.submittedItemRevisionStatus?.state || r.publishedItemRevisionStatus?.state || null,
        published: brief(r.publishedItemRevisionStatus),
        submitted: brief(r.submittedItemRevisionStatus),
        takenDown: r.takenDown ?? null,
        warned: r.warned ?? null,
        source: 'chromewebstore/v2:fetchStatus',
      }, null, 1));
      return 0;
    }
    throw Object.assign(new Error('按 --channel cdp 指定'), { code: 'FORCE_CDP' });
  } catch (e) {
    if (!isUnavailable(e) && e.code !== 'FORCE_CDP' && !/本地没有条目缓存|缓存里没有/.test(e.message || '')) {
      adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
      return 1;
    }
    if (e.code !== 'FORCE_CDP' && !isUnavailable(e)) adapterOutput.error('本地没有条目缓存，改用控制台读取。');

    const tab = await Tab.open();
    try {
      const item = await ensureItem(tab, args.item);
      await tab.go(urls.item(item.id, 'edit/status'));
      const text = await waitText(tab, { must: ['草稿', '已发布'] });
      const head = text.match(/状态：\s*(.+?)\s*ID：/);
      const body = await tab.eval(`(() => { const m = document.querySelector('main'); return (m ? m.innerText : '').replace(/\\s+/g, ' '); })()`);
      adapterOutput.log(JSON.stringify({
        id: item.id,
        name: item.name,
        channel: 'cdp',
        state: head ? head[1] : null,
        page: body.split('评分').pop().replace(/^\s*/, '').slice(0, 300),
        draftPublished: /该草稿未发布/.test(body) ? false : null,
      }, null, 1));
      return 0;
    } catch (e2) {
      adapterOutput.error('读取失败：' + e2.message);
      await tab.dump('status-fail', e2);
      return 1;
    } finally {
      await tab.close();
    }
  }
}
