import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 改文章：正文 PATCH 到 {id}/draft。草稿与已发布文章都走这条路。
// 已发布的文章改正文会重新过审；先读现状，与目标一致就不提交。
import { loadArticleDraft } from '../lib/draft.mjs';
import { toZhihuHtml, htmlToPlain, squash, findLeak, calcTitleLength, TITLE_MAX } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

async function readArticle(tab, id) {
  // 已发布走 /api/articles/{id}，未发布只有 /draft 分支
  const a = await cdp.fetchJson(tab, `/api/articles/${id}`);
  if (a.status === 200 && a.json) return a.json;
  const d = await cdp.fetchJson(tab, `/api/articles/${id}/draft`);
  if (d.status === 200 && d.json) return { ...d.json, __draft: true };
  return null;
}

export async function run(args) {
  const id = String(args.id || '');
  if (!/^\d+$/.test(id) || !args.file) {
    adapterOutput.error('用法：zhihu edit --type article --id <文章ID> --file <稿.md> [--exec]');
    return 1;
  }
  const { title, body } = loadArticleDraft(args.file);
  const html = toZhihuHtml(body);
  const len = calcTitleLength(title);
  adapterOutput.log(`文章 ${id}  新标题（${len}/${TITLE_MAX}）：${title}`);
  adapterOutput.log(`新正文 ${body.length} 字`);
  if (len > TITLE_MAX) { adapterOutput.error('标题超长'); return 1; }
  const leak = findLeak(title + '\n' + body);
  if (leak) { adapterOutput.error(`稿件含不该公开的内容（${leak.label}）：${leak.sample}`); return 1; }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go('https://zhuanlan.zhihu.com/write');
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '写文章页');

    const before = await readArticle(tab, id);
    if (!before) { adapterOutput.error(`读不到文章 ${id}，可能已删或不属于当前账号`); return 1; }
    const me = await cdp.fetchJson(tab, 'https://www.zhihu.com/api/v4/me');
    const owner = before.author?.id ?? before.creator?.id;
    if (me.status !== 200 || !me.json?.id || !owner || String(owner) !== String(me.json.id)) { adapterOutput.error('无法确认文章归属当前账号。'); return 1; }
    adapterOutput.log(`现状标题「${before.title || ''}」 ${htmlToPlain(before.content || '').length} 字${before.__draft ? '（草稿）' : ''}`);

    const same = String(before.title || '').trim() === title && squash(htmlToPlain(before.content || '')) === squash(body);
    if (same) { adapterOutput.log('\n与现状一致，不提交。'); return 0; }
    if (!args.exec) {
      adapterOutput.log('\n干跑结束。加 --exec 才会提交改动。');
      return 0;
    }

    attempted = true;
    const r = await cdp.postJson(tab, `/api/articles/${id}/draft`, { title, content: html, delta_time: 0 }, { as: 'PATCH' });
    if (r.status !== 200) {
      adapterOutput.error(`提交失败（HTTP ${r.status}）：${(r.text || '').slice(0, 300)}`);
      return 1;
    }

    for (let i = 1; i <= 8; i++) {
      const now = await readArticle(tab, id).catch(() => null);
      if (now && String(now.title || '').trim() === title && squash(htmlToPlain(now.content || '')) === squash(body)) {
        adapterOutput.log(`\nverified  文章 ${id} 标题与正文均已更新`);
        return 0;
      }
      await cdp.sleep(2000);
    }
    adapterOutput.log('\nsubmitted  已提交但回读未一致，去编辑器核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('edit-article-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
