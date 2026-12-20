import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 发布文章：在草稿基础上 PUT 到 publish。
// 默认 dry-run；--exec 才真发。发完回读「我的文章」列表，按 ID + 标题命中才算 verified。
import { loadArticleDraft } from '../lib/draft.mjs';
import { toZhihuHtml, findLeak, calcTitleLength, TITLE_MAX, htmlToPlain, squash } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

const WRITE = 'https://zhuanlan.zhihu.com/write';

async function myArticles(tab) {
  const me = await cdp.fetchJson(tab, '/api/v4/me');
  if (me.status !== 200 || !me.json?.url_token) return null;
  const r = await cdp.fetchJson(tab, `/api/v4/members/${me.json.url_token}/articles?limit=20&offset=0&include=data[*].title`);
  if (r.status !== 200 || !r.json) return null;
  return Array.isArray(r.json.data) ? r.json.data : null;
}

export async function run(args) {
  if (!args.file) {
    adapterOutput.error('用法：zhihu publish --type article --file <稿.md> [--columns <专栏ID>] [--exec]');
    return 1;
  }
  const { title, body } = loadArticleDraft(args.file);
  const html = toZhihuHtml(body);
  const len = calcTitleLength(title);
  adapterOutput.log(`标题（${len}/${TITLE_MAX}）：${title}`);
  adapterOutput.log(`正文 ${body.length} 字 → ${html.length} 字符 HTML`);
  if (len > TITLE_MAX) { adapterOutput.error('标题超长，平台会拒'); return 1; }
  const leak = findLeak(title + '\n' + body);
  if (leak) { adapterOutput.error(`稿件含不该公开的内容（${leak.label}）：${leak.sample}`); return 1; }
  if (args.columns) adapterOutput.log(`投专栏 ${args.columns}`);
  if (!args.exec) {
    adapterOutput.log('\n干跑结束。加 --exec 才会真的发布（对外可见）。');
    return 0;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go(WRITE);
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '写文章页');

    const me = await cdp.fetchJson(tab, 'https://www.zhihu.com/api/v4/me');
    if (me.status !== 200 || !me.json?.id) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }

    // 发前记下现有文章 ID，回读只认「之前没有的那条」
    const baseline = await myArticles(tab);
    if (!baseline) { adapterOutput.error('未确认发布前文章列表，停止提交。'); return 1; }
    const before = new Set(baseline.map(a => String(a.id)));

    // 1) 建壳 2) 写正文（与存草稿同一套接口，避免「只发了标题」的半成品）
    attempted = true;
    const shell = await cdp.postJson(tab, '/api/articles/drafts', { title, delta_time: 0, can_reward: false });
    if (shell.status !== 200 || !shell.json?.id) {
      adapterOutput.error(`建稿失败（HTTP ${shell.status}）：${(shell.text || '').slice(0, 300)}`);
      return 3;
    }
    const id = shell.json.id;
    adapterOutput.log(`  已建稿 ${id}`);

    const w = await cdp.postJson(tab, `/api/articles/${id}/draft`, { title, content: html, delta_time: 0 }, { as: 'PATCH' });
    if (w.status !== 200) {
      adapterOutput.error(`写正文失败（HTTP ${w.status}）：${(w.text || '').slice(0, 300)}`);
      adapterOutput.error(`  稿 ${id} 停在草稿，未发布`);
      return 3;
    }

    const draft = await cdp.fetchJson(tab, `/api/articles/${id}/draft`);
    if (draft.status !== 200 || String(draft.json?.title || '').trim() !== title || squash(htmlToPlain(draft.json?.content)) !== squash(body)) {
      adapterOutput.error(`草稿 ${id} 的标题或正文未回读确认，停止发布。`);
      return 3;
    }
    // 3) 发布
    const pub = await cdp.postJson(tab, `/api/articles/${id}/publish`, {
      title,
      content: html,
      column: args.columns ? String(args.columns) : null,
    }, { as: 'PUT' });
    if (pub.status !== 200) {
      adapterOutput.error(`发布失败（HTTP ${pub.status}）：${(pub.text || '').slice(0, 300)}`);
      adapterOutput.error(`  稿 ${id} 仍是草稿，未对外可见`);
      return 3;
    }

    // 4) 回读「我的文章」：新出现的、标题对上的那条才算
    for (let i = 1; i <= 12; i++) {
      const now = await myArticles(tab).catch(() => null);
      if (now) {
        const hit = now.find(a => !before.has(String(a.id)) && String(a.id) === String(id));
        if (hit) {
          const detail = await cdp.fetchJson(tab, `/api/articles/${id}`).catch(() => null);
          if (detail?.status === 200 && String(detail.json?.title || '').trim() === title && squash(htmlToPlain(detail.json?.content)) === squash(body)) {
            adapterOutput.log(`\nverified  文章 ${hit.id} 标题与正文已回读一致 https://zhuanlan.zhihu.com/p/${hit.id}`);
            return 0;
          }
        }
      }
      await cdp.sleep(3000);
    }
    adapterOutput.log(`\nsubmitted  已提交发布（稿 ${id}），列表还没回读到，去后台核对，先别重发。`);
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('publish-article-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
