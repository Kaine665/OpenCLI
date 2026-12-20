import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 单篇数据：回答走 /api/v4/answers/{id}，文章走 zhuanlan /api/articles/{id}。
// 知乎口径与小红书不同：浏览/赞同/喜欢/收藏/评论，没有「曝光」。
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
  const type = String(args.type || '').trim();
  if (!id) {
    adapterOutput.error('用法：zhihu stats --type answer|article --id <内容ID>');
    return 1;
  }
  if (!type) {
    adapterOutput.error('要指定 --type answer 或 --type article（两者的接口和字段不一样）');
    return 1;
  }

  const tab = await cdp.Tab.open();
  try {
    await tab.go(HOME);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 15000, '知乎首页加载');

    const path = type === 'answer'
      ? `/api/v4/answers/${id}?include=content,voteup_count,comment_count,created_time,updated_time,thanks_count,favlists_count,question.title`
      : `https://zhuanlan.zhihu.com/api/articles/${id}`;
    const r = await cdp.fetchJson(tab, path);
    if (r.status !== 200 || !r.json) {
      adapterOutput.error(`取数据失败（HTTP ${r.status}）：${(r.text || '').slice(0, 200)}`);
      return 1;
    }
    const d = r.json;

    if (type === 'answer') {
      const q = d.question || {};
      adapterOutput.log(`回答 ${id}  ${d.created_time ? fmt(d.created_time) : ''}`);
      adapterOutput.log(`  问题：${q.title || '(无题)'}（${q.id || '?'}）`);
      adapterOutput.log(`  赞同 ${d.voteup_count ?? 'null'}  评论 ${d.comment_count ?? 'null'}  感谢 ${d.thanks_count ?? 'null'}  收藏 ${d.favlists_count ?? 'null'}`);
      adapterOutput.log('  浏览 null（回答接口不返回浏览量，需创作中心数据页）');
    } else {
      adapterOutput.log(`文章 ${id}  ${d.created ? fmt(d.created) : ''}`);
      adapterOutput.log(`  标题：${d.title || '(无题)'}`);
      adapterOutput.log(`  赞同 ${d.voteup_count ?? 'null'}  评论 ${d.comment_count ?? 'null'}`);
    }
    return 0;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('stats-fail', e)); } catch {}
    return 1;
  } finally {
    await tab.close();
  }
}
