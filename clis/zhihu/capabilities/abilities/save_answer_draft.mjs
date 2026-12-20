import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 存回答草稿：POST /api/v4/questions/{问题ID}/draft，写完用 GET 同一路径回读比对。
// 知乎的回答没有预览态，草稿是发布前唯一的中间态；这一步不改动问题下任何对外内容。
// 默认 dry-run，只有 --exec 才真的写。
import { loadAnswerBody } from '../lib/draft.mjs';
import { toZhihuHtml, htmlToPlain, squash, findLeak } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';

const HOME = 'https://www.zhihu.com/';
const draftPath = qid => `/api/v4/questions/${qid}/draft`;
// 与页面自己提交的 body 同构。settings 少给会报「参数错误」，所以照抄默认值。
function payload(html) {
  return {
    content: html,
    delta_time: 0,
    draft_type: 'normal',
    settings: {
      reshipment_settings: 'allowed',
      columns: null,
      comment_permission: 'all',
      can_reward: false,
      tagline: '',
      disclaimer_status: 'close',
      disclaimer_type: 'none',
      commercial_report_info: { is_report: false },
    },
  };
}

async function readDraft(tab, qid) {
  const r = await cdp.fetchJson(tab, draftPath(qid));
  if ([404,410].includes(r.status)) return null;
  if (r.status !== 200 || !r.json) throw new Error(`读取草稿状态失败 HTTP ${r.status}`);
  return r.json;
}

export async function run(args) {
  const qid = String(args.question || '');
  if (!/^\d+$/.test(qid)) {
    adapterOutput.error('用法：zhihu draft --type answer --question <问题ID> --file <稿.md> [--exec]');
    return 1;
  }
  if (!args.file) {
    adapterOutput.error('缺 --file <稿.md>（回答稿子整份都是正文，不需要标题行）');
    return 1;
  }

  const { body } = loadAnswerBody(args.file);
  const html = toZhihuHtml(body);
  adapterOutput.log(`问题 ${qid}`);
  adapterOutput.log(`正文 ${body.length} 字 / ${body.split('\n').length} 行 → ${html.length} 字符 HTML`);
  const leak = findLeak(body);
  if (leak) {
    adapterOutput.error(`正文含不该公开的内容（${leak.label}）：${leak.sample}`);
    return 1;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    // 直接进问题页：我们要的就是这个问题的上下文，而且首页广告多、偶发一直不 complete
    await tab.go(`https://www.zhihu.com/question/${qid}`);
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '问题页加载');

    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status !== 200 || !me.json?.id) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }

    // 已有草稿会被整份覆盖，先告诉用户草稿箱里现在有什么
    const old = await readDraft(tab, qid);
    const oldLen = old?.content ? htmlToPlain(old.content).length : 0;
    adapterOutput.log(oldLen ? `草稿箱已有该问题草稿 ${oldLen} 字，本次会被覆盖` : '该问题下没有旧草稿');

    if (!args.exec) {
      adapterOutput.log('\n干跑结束。加 --exec 才会写入草稿箱（不会发布）。');
      return 0;
    }

    attempted = true;
    const w = await cdp.postJson(tab, draftPath(qid), payload(html));
    if (w.status !== 200) {
      adapterOutput.error(`草稿请求返回 HTTP ${w.status}，实际结果待确认，继续回读。`);
    }

    // 回读：接口返回 200 不等于内容存下来了，草稿箱里读到的才算数
    for (let i = 1; i <= 6; i++) {
      const now = await readDraft(tab, qid).catch(() => null);
      if (now && squash(htmlToPlain(now.content)) === squash(body)) {
        adapterOutput.log(`\nverified  草稿已存入，回读 ${htmlToPlain(now.content).length} 字，与本稿一致`);
        adapterOutput.log(`  草稿在 https://www.zhihu.com/question/${qid} 的编辑器里，未发布`);
        return 0;
      }
      if (now) adapterOutput.log(`  回读 ${i}/6：草稿 ${htmlToPlain(now.content || '').length} 字，还在等同步`);
      await cdp.sleep(1500);
    }
    adapterOutput.log('\nsubmitted  请求已发出，但未确认草稿实际结果，去编辑器核对，先别重发。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('draft-answer-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
