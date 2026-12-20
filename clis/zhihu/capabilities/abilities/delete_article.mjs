import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 删文章：DELETE /api/articles/{文章ID}。默认 dry-run，--exec 才真删。
// 只接受显式 ID；删前读一次确认存在与标题，删后回读确认消失。
import * as cdp from '../lib/cdp.mjs';
import { htmlToPlain } from '../lib/text.mjs';
import { deletionReadState } from '../../../_shared/capabilities/write-result.mjs';

async function readArticle(tab, id) {
  const a = await cdp.fetchJson(tab, `/api/articles/${id}`);
  if (a.status === 200 && a.json) return a.json;
  const d = await cdp.fetchJson(tab, `/api/articles/${id}/draft`);
  if (d.status === 200 && d.json) return { ...d.json, __draft: true };
  if (deletionReadState(a) === 'missing' && deletionReadState(d) === 'missing') return null;
  throw new Error(`读取文章状态失败 HTTP ${a.status}/${d.status}`);
}

export async function run(args) {
  const id = String(args.id || '');
  if (!/^\d+$/.test(id)) {
    adapterOutput.error('用法：zhihu rm --type article --id <文章ID> [--exec]');
    return 1;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go('https://zhuanlan.zhihu.com/write');
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '写文章页');

    const me = await cdp.fetchJson(tab, 'https://www.zhihu.com/api/v4/me');
    if (me.status !== 200 || !me.json?.id) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }
    const target = await readArticle(tab, id);
    if (!target) { adapterOutput.error(`读不到文章 ${id}，已删或不存在`); return 1; }
    const owner = target.author?.id ?? target.creator?.id;
    if (!owner || String(owner) !== String(me.json.id)) { adapterOutput.error('无法确认文章归属当前账号，已停止。'); return 1; }

    adapterOutput.log(`目标文章 ${id}`);
    adapterOutput.log(`  标题：${target.title || '(无标题)'}`);
    adapterOutput.log(`  状态：${target.__draft ? '草稿（未发布）' : '已发布'}`);
    adapterOutput.log(`  正文：${htmlToPlain(target.content || '').length} 字`);

    if (!args.exec) {
      adapterOutput.log('\n干跑结束：将删除上述文章。加 --exec 才真删。');
      return 0;
    }

    attempted = true;
    const r = await cdp.postJson(tab, `/api/articles/${id}`, null, { as: 'DELETE' });
    if (r.status !== 200 && r.status !== 204) {
      adapterOutput.error(`删除失败（HTTP ${r.status}）：${(r.text || '').slice(0, 300)}`);
      return 1;
    }

    for (let i = 1; i <= 8; i++) {
      const now = await readArticle(tab, id).catch(() => undefined);
      if (now === null) {
        adapterOutput.log(`\nverified  文章 ${id} 已消失`);
        return 0;
      }
      await cdp.sleep(1500);
    }
    adapterOutput.log('\nsubmitted  已提交删除但还能读到，去后台核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('rm-article-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
