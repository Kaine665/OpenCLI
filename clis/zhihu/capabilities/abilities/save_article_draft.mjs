import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 存文章草稿：POST /zhuanlan.zhihu.com/api/articles/drafts 建壳 → PATCH .../{id}/draft 写正文 → GET 回读。
// 三步是页面自己走的路：建壳只带标题，正文单独 PATCH。默认 dry-run，--exec 才写。
import { loadArticleDraft } from '../lib/draft.mjs';
import { toZhihuHtml, htmlToPlain, squash, findLeak, calcTitleLength, TITLE_MAX } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

const WRITE = 'https://zhuanlan.zhihu.com/write';

const articlePath = id => `/api/articles/${id}/draft`;
const draftPath = id => `/api/articles/${id}/draft`;

// 未发布的文章只在 /draft 分支存在：/api/articles/{id} 对草稿返回 404。
async function readArticle(tab, id) {
  const r = await cdp.fetchJson(tab, articlePath(id));
  if (r.status !== 200 || !r.json) return null;
  return r.json;
}

export async function run(args) {
  if (!args.file) {
    adapterOutput.error('用法：zhihu draft --type article --file <稿.md> [--exec]');
    return 1;
  }

  const { title, body } = loadArticleDraft(args.file);
  const html = toZhihuHtml(body);
  const len = calcTitleLength(title);
  adapterOutput.log(`标题（${len}/${TITLE_MAX}）：${title}`);
  adapterOutput.log(`正文 ${body.length} 字 → ${html.length} 字符 HTML`);
  if (len > TITLE_MAX) {
    adapterOutput.error(`标题超长：${len} > ${TITLE_MAX}`);
    return 1;
  }
  const leak = findLeak(title + '\n' + body);
  if (leak) {
    adapterOutput.error(`稿件含不该公开的内容（${leak.label}）：${leak.sample}`);
    return 1;
  }
  if (!args.exec) {
    adapterOutput.log('\n干跑结束。加 --exec 才会建草稿（不会发布）。');
    return 0;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    // 文章接口在 zhuanlan 域，必须先把标签页放到该域下，同源 fetch 才带得上 Cookie
    await tab.go(WRITE);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 25000, '写文章页加载');

    const me = await cdp.fetchJson(tab, 'https://www.zhihu.com/api/v4/me');
    if (me.status !== 200 || !me.json?.id) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }

    // 第一步：建壳。只带标题，返回文章 ID。
    attempted = true;
    const shell = await cdp.postJson(tab, '/api/articles/drafts', { title, delta_time: 0, can_reward: false });
    if (shell.status !== 200 || !shell.json?.id) {
      adapterOutput.error(`建草稿请求返回 HTTP ${shell.status}，但未确认创建结果。先检查已有草稿，避免重复创建。`);
      if (shell.json?.id) adapterOutput.error(`响应中的草稿 ID：${shell.json.id}，待核实。`);
      return 3;
    }
    const id = shell.json.id;
    adapterOutput.log(`  已建草稿 ${id}`);

    // 第二步：写正文。标题一并带上，避免只存了壳。
    const w = await cdp.postJson(tab, draftPath(id), { title, content: html, delta_time: 0 }, { as: 'PATCH' });
    if (w.status !== 200) {
      adapterOutput.error(`写正文失败（HTTP ${w.status}）：${(w.text || '').slice(0, 300)}`);
      adapterOutput.error(`  草稿壳已存在（${id}），继续回读确认正文。`);
    }

    // 第三步：回读。正文与标题都对上才算 verified。
    for (let i = 1; i <= 8; i++) {
      const now = await readArticle(tab, id).catch(() => null);
      if (now) {
        const okTitle = String(now.title || '').trim() === title;
        const okBody = squash(htmlToPlain(now.content || '')) === squash(body);
        if (okTitle && okBody) {
          adapterOutput.log(`\nverified  草稿 ${id} 标题与正文均已回读一致`);
          adapterOutput.log(`  编辑器 https://zhuanlan.zhihu.com/p/${id}/edit  未发布`);
          return 0;
        }
        adapterOutput.log(`  回读 ${i}/8：标题${okTitle ? '对' : '不符'}，正文 ${htmlToPlain(now.content || '').length}/${htmlToPlain(html).length} 字`);
      }
      await cdp.sleep(1500);
    }
    adapterOutput.log(`\nsubmitted  草稿 ${id} 已建，但回读未完全一致，去编辑器核对，先别重跑。`);
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('draft-article-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
