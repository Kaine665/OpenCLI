import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 修改已回答的正文：PATCH /api/v4/answers/{回答ID}。
// 改完会重新过审，历史流量不清零但会断档，所以先读现状、与目标一样就拒提交。
import { loadAnswerBody } from '../lib/draft.mjs';
import { toZhihuHtml, htmlToPlain, squash, findLeak } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

async function readAnswer(tab, id) {
  const r = await cdp.fetchJson(tab, `/api/v4/answers/${id}?include=content`);
  if (r.status !== 200 || !r.json) return null;
  return r.json;
}

export async function run(args) {
  const id = String(args.id || '');
  if (!/^\d+$/.test(id) || !args.file) {
    adapterOutput.error('用法：zhihu edit --type answer --id <回答ID> --file <稿.md> [--exec]');
    return 1;
  }
  const { body } = loadAnswerBody(args.file);
  const html = toZhihuHtml(body);
  adapterOutput.log(`回答 ${id}  新正文 ${body.length} 字`);
  const leak = findLeak(body);
  if (leak) { adapterOutput.error(`正文含不该公开的内容（${leak.label}）：${leak.sample}`); return 1; }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go('https://www.zhihu.com/');
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '知乎首页');

    const before = await readAnswer(tab, id);
    if (!before) {
      adapterOutput.error(`读不到回答 ${id}，可能已删、不属于当前账号，或需要登录`);
      return 1;
    }
    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status !== 200 || !me.json?.url_token || before.author?.url_token !== me.json.url_token) { adapterOutput.error('无法确认回答归属当前账号。'); return 1; }
    const oldText = htmlToPlain(before.content || '');
    adapterOutput.log(`现状 ${oldText.length} 字，作者 ${before.author?.name || '?'}`);
    if (squash(oldText) === squash(body)) {
      adapterOutput.log('\n要改的正文与现状一致，不提交（避免无意义重新过审）。');
      return 0;
    }
    if (!args.exec) {
      adapterOutput.log('\n干跑结束。加 --exec 才会提交改动（会重新过审）。');
      return 0;
    }

    attempted = true;
    const r = await cdp.postJson(tab, `/api/v4/answers/${id}`, { content: html }, { as: 'PATCH' });
    if (r.status !== 200) {
      adapterOutput.error(`提交失败（HTTP ${r.status}）：${(r.text || '').slice(0, 300)}`);
      return 1;
    }

    for (let i = 1; i <= 8; i++) {
      const now = await readAnswer(tab, id).catch(() => null);
      if (now && squash(htmlToPlain(now.content || '')) === squash(body)) {
        adapterOutput.log(`\nverified  回答 ${id} 正文已更新（${htmlToPlain(now.content).length} 字）`);
        return 0;
      }
      await cdp.sleep(2000);
    }
    adapterOutput.log('\nsubmitted  已提交但回读未更新，去回答页核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('edit-answer-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
