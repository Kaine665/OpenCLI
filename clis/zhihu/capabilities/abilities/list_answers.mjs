import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查看我的回答：GET /api/v4/members/{token}/answers。
// 回答必须挂在问题下，所以每条都带问题 ID 与标题——后面发布/修改都要用它定位。
import * as cdp from '../lib/cdp.mjs';

const HOME = 'https://www.zhihu.com/';
const INCLUDE = 'data[*].content,voteup_count,comment_count,created_time,updated_time,question.id,question.title';

function fmt(t) {
  if (!t) return '?';
  const d = new Date(t * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function run(args) {
  const limit = Number(args.limit || 20);
  const tab = await cdp.Tab.open();
  try {
    await tab.go(HOME);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 15000, '知乎首页加载');

    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status !== 200 || !me.json?.url_token) {
      adapterOutput.error(`取账号失败（HTTP ${me.status}），先跑 zhihu whoami 看登录态`);
      return me.status === 401 || me.status === 403 ? 2 : 1;
    }
    const token = me.json.url_token;

    const rows = [];
    let offset = 0;
    while (rows.length < limit) {
      const r = await cdp.fetchJson(tab, `/api/v4/members/${token}/answers?limit=${Math.min(20, limit - rows.length)}&offset=${offset}&include=${encodeURIComponent(INCLUDE)}`);
      if (r.status !== 200 || !r.json) {
        adapterOutput.error(`拉回答列表失败（HTTP ${r.status}）：${(r.text || '').slice(0, 200)}`);
        return 1;
      }
      const data = r.json.data || [];
      rows.push(...data);
      if (r.json.paging?.is_end || !data.length) break;
      offset += data.length;
    }

    if (!rows.length) {
      adapterOutput.log('账号下暂无回答');
      return 0;
    }
    adapterOutput.log(`共 ${rows.length} 条回答：`);
    for (const a of rows) {
      const q = a.question || {};
      adapterOutput.log(`  ${a.id}  ${fmt(a.created_time)}  ${(q.title || '(无题)').slice(0, 34)}`);
      adapterOutput.log(`    问题 ${q.id}  赞同 ${a.voteup_count ?? 'null'}  评论 ${a.comment_count ?? 'null'}`);
    }
    return 0;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('list-answers-fail', e)); } catch {}
    return 1;
  } finally {
    await tab.close();
  }
}
