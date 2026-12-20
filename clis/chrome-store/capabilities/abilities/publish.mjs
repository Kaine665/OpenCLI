import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 提交审核：默认 dry-run，--exec 才提交；提交后回读状态，未回读不报成功。
import { publish, fetchStatus } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';
import { confirmedItem, assertExpectedPublisher } from '../lib/write-state.mjs';
import { observeWriteResult } from '../../../_shared/capabilities/write-result.mjs';

export async function run(args, context) {
  let attempted = false;
  try {
    const item = resolve(args.item);
    if (args.staged !== undefined && args.staged !== true) throw new Error('--staged 必须是独立开关');
    const body = args.staged === true ? { publishType: 'STAGED_PUBLISH' } : { publishType: 'DEFAULT_PUBLISH' };

    if (!args.exec) {
      adapterOutput.log(JSON.stringify({
        dryRun: true, action: 'publish', id: item.id, name: item.name, body,
        note: '确认无误后加 --exec；提交即进入审核队列，按钮只按一次。',
      }, null, 1));
      return 0;
    }

    assertExpectedPublisher(context);
    const before = confirmedItem(await fetchStatus(item.id), item.id);
    if (!before || ['PENDING_REVIEW','STAGED'].includes(before.submittedItemRevisionStatus?.state)) throw new Error('条目状态未确认或已有待处理提交，已停止。');
    attempted = true;
    const r = await publish(item.id, body);
    const outcome = await observeWriteResult(async () => confirmedItem(await fetchStatus(item.id), item.id), after => ['PENDING_REVIEW','STAGED'].includes(after.submittedItemRevisionStatus?.state));
    const state = outcome.observed?.submittedItemRevisionStatus?.state || null;
    const ok = outcome.code === 0;
    adapterOutput.log(JSON.stringify({
      action: 'publish', id: item.id, name: item.name, state, verified: ok,
      warnings: r?.warningInfo || null,
      note: ok ? null : '回读没看到待审/已暂存状态，结果未确认；不要重复提交，先 chrome status 看一眼。',
    }, null, 1));
    return outcome.code;
  } catch (e) {
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return attempted ? 3 : 1;
  }
}
