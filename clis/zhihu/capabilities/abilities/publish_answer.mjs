import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 发布回答：POST /api/v4/questions/{问题ID}/answers。
// 回答必须挂在已有问题下，所以 --question 是必填；默认 dry-run，--exec 才真发。
import { loadAnswerBody } from '../lib/draft.mjs';
import { toZhihuHtml, findLeak, htmlToPlain, squash } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

async function myAnswers(tab, token) {
  const r = await cdp.fetchJson(tab, `/api/v4/members/${token}/answers?limit=20&offset=0&include=data[*].question.id`);
  if (r.status !== 200 || !r.json) return null;
  return Array.isArray(r.json.data) ? {items:r.json.data,complete:r.json.paging?.is_end===true} : null;
}

export async function run(args) {
  const qid = String(args.question || '');
  if (!/^\d+$/.test(qid) || !args.file) {
    adapterOutput.error('用法：zhihu publish --type answer --question <问题ID> --file <稿.md> [--exec]');
    return 1;
  }

  const { body } = loadAnswerBody(args.file);
  const html = toZhihuHtml(body);
  adapterOutput.log(`问题 ${qid}`);
  adapterOutput.log(`正文 ${body.length} 字 → ${html.length} 字符 HTML`);
  const leak = findLeak(body);
  if (leak) { adapterOutput.error(`正文含不该公开的内容（${leak.label}）：${leak.sample}`); return 1; }
  if (!args.exec) {
    adapterOutput.log('\n干跑结束。加 --exec 才会真的发布（发出去就在问题下对所有人可见）。');
    return 0;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go(`https://www.zhihu.com/question/${qid}`);
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '问题页加载');

    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status !== 200 || !me.json?.url_token) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }
    const token = me.json.url_token;

    // 发前记下已有回答 ID：回读只认「之前没有的那条」，防止把旧回答当成新发的
    const baseline = await myAnswers(tab, token);
    if (!baseline) { adapterOutput.error('未确认发布前回答列表，停止提交。'); return 1; }
    const before = new Set(baseline.items.map(a => String(a.id)));
    adapterOutput.log(`发前账号下 ${before.size} 条回答`);

    attempted = true;
    const r = await cdp.postJson(tab, `/api/v4/questions/${qid}/answers`, {
      content: html,
      reshipment_settings: 'allowed',
      comment_permission: 'all',
      can_reward: false,
    });
    if (r.status !== 200) {
      adapterOutput.error(`发布请求返回 HTTP ${r.status}，实际结果可能尚未确认，继续回读。`);
    }

    // 回读：新回答出现在「我的回答」里，且挂的是同一个问题
    for (let i = 1; i <= 12; i++) {
      const now = await myAnswers(tab, token).catch(() => null);
      if (now && (baseline.complete || (r.status === 200 && r.json?.id))) {
        const candidates = now.items.filter(a => !before.has(String(a.id)) && String(a.question?.id) === qid && (r.status !== 200 || !r.json?.id || String(a.id) === String(r.json.id)));
        const hit = candidates.length === 1 ? candidates[0] : null;
        if (hit) {
          const detail = await cdp.fetchJson(tab, `/api/v4/answers/${hit.id}?include=content`).catch(() => null);
          if (detail?.status === 200 && detail.json?.author?.url_token === token && squash(htmlToPlain(detail.json.content)) === squash(body)) {
            adapterOutput.log(`\nverified  回答 ${hit.id} 正文已回读一致 https://www.zhihu.com/question/${qid}/answer/${hit.id}`);
            return 0;
          }
        }
      }
      await cdp.sleep(3000);
    }
    adapterOutput.log('\nsubmitted  请求已发出，但「我的回答」里还没确认实际结果，去问题页核对，先别重发。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('publish-answer-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
