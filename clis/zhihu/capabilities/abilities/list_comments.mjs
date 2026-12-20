import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 读评论：GET /api/v4/answers/{id}/comments 或 /api/v4/articles/{id}/comments。
// 知乎评论是两级：一级评论 + 楼中楼（child_comments）。这里只列一级，楼中楼计数一并带出。
import * as cdp from '../lib/cdp.mjs';

const HOME = 'https://www.zhihu.com/';

function fmt(t) {
  if (!t) return '?';
  const d = new Date(t * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function run(args) {
  const id = String(args.id || '').trim();
  const type = String(args.type || 'answer');
  const limit = Number(args.limit || 20);
  if (!id) {
    adapterOutput.error('用法：zhihu comments --type answer|article --id <内容ID> [--limit 20]');
    return 1;
  }

  const tab = await cdp.Tab.open();
  try {
    await tab.go(HOME);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 15000, '知乎首页加载');

    const path = `/api/v4/${type === 'article' ? 'articles' : 'answers'}/${id}/comments?limit=${limit}&offset=0&order=normal&status=open`;
    const r = await cdp.fetchJson(tab, path);
    if (r.status !== 200 || !r.json) {
      adapterOutput.error(`拉评论失败（HTTP ${r.status}）：${(r.text || '').slice(0, 200)}`);
      return 1;
    }
    const rows = r.json.data || [];
    if (!rows.length) {
      adapterOutput.log('这条内容下暂无评论');
      return 0;
    }
    const total = r.json.paging?.totals ?? rows.length;
    adapterOutput.log(`评论 ${rows.length}/${total} 条：`);
    for (const c of rows) {
      const who = c.author?.name || '(匿名)';
      const kids = c.child_comments?.length || 0;
      adapterOutput.log(`  ${c.id}  ${fmt(c.created_time)}  ${who}  赞同 ${c.vote_count ?? 'null'}${kids ? `  楼中楼 ${kids}` : ''}`);
      adapterOutput.log(`    ${(c.content || '').replace(/\s+/g, ' ').slice(0, 80)}`);
    }
    return 0;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('comments-fail', e)); } catch {}
    return 1;
  } finally {
    await tab.close();
  }
}
