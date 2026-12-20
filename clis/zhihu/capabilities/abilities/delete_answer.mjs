import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 删除回答：DELETE /api/v4/answers/{回答ID}。默认 dry-run，--exec 才真删。
// 只接受显式 ID；删前先确认这条确实属于当前账号，避免删错。
import * as cdp from '../lib/cdp.mjs';
import { htmlToPlain } from '../lib/text.mjs';
import { deletionReadState } from '../../../_shared/capabilities/write-result.mjs';

async function readAnswer(tab, id) {
  const r = await cdp.fetchJson(tab, `/api/v4/answers/${id}?include=content`);
  const state = deletionReadState(r);
  if (state === 'missing') return null;
  if (state !== 'present') throw new Error(`读取回答状态失败 HTTP ${r.status}`);
  return r.json;
}

export async function run(args) {
  const id = String(args.id || '');
  if (!/^\d+$/.test(id)) {
    adapterOutput.error('用法：zhihu rm --type answer --id <回答ID> [--exec]');
    return 1;
  }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    await tab.go('https://www.zhihu.com/');
    await cdp.waitFor(tab, `document.readyState !== 'loading'`, 25000, '知乎首页');

    const me = await cdp.fetchJson(tab, '/api/v4/me');
    if (me.status !== 200 || !me.json?.url_token) {
      adapterOutput.error(`未登录（HTTP ${me.status}），先跑 zhihu whoami`);
      return 2;
    }
    const target = await readAnswer(tab, id);
    if (!target) { adapterOutput.error(`读不到回答 ${id}，已删或不存在`); return 1; }
    if (target.author?.url_token !== me.json.url_token) {
      adapterOutput.error(`回答 ${id} 作者是 ${target.author?.name || '?'}，不是你，拒绝删除`);
      return 1;
    }

    adapterOutput.log(`目标回答 ${id}`);
    adapterOutput.log(`  问题：${target.question?.title || '(未取到)'}`);
    adapterOutput.log(`  正文：${htmlToPlain(target.content || '').slice(0, 60)}…（${htmlToPlain(target.content || '').length} 字）`);
    adapterOutput.log(`  赞同 ${target.voteup_count ?? '-'}  评论 ${target.comment_count ?? '-'}`);

    if (!args.exec) {
      adapterOutput.log('\n干跑结束：将删除上述回答。加 --exec 才真删。');
      return 0;
    }

    attempted = true;
    const r = await cdp.postJson(tab, `/api/v4/answers/${id}`, null, { as: 'DELETE' });
    if (r.status !== 200 && r.status !== 204) {
      adapterOutput.error(`删除失败（HTTP ${r.status}）：${(r.text || '').slice(0, 300)}`);
      return 1;
    }

    for (let i = 1; i <= 8; i++) {
      const now = await readAnswer(tab, id).catch(() => undefined);
      if (now === null) {
        adapterOutput.log(`\nverified  回答 ${id} 已消失`);
        return 0;
      }
      await cdp.sleep(2000);
    }
    adapterOutput.log('\nsubmitted  已提交删除但还能读到，去问题页核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('rm-answer-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
