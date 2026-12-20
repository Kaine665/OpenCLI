import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 取消待审提交：先看有没有待审，再决定是否调用；默认 dry-run。
import { cancelSubmission, fetchStatus } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';
import { confirmedItem, assertExpectedPublisher } from '../lib/write-state.mjs';
import { observeWriteResult } from '../../../_shared/capabilities/write-result.mjs';

export async function run(args, context) {
  let attempted = false;
  try {
    const item = resolve(args.item);
    const before = confirmedItem(await fetchStatus(item.id), item.id);
    if (!before) throw new Error('未取得目标条目状态');
    const pending = before?.submittedItemRevisionStatus?.state || null;

    if (!args.exec) {
      adapterOutput.log(JSON.stringify({
        dryRun: true, action: 'cancelSubmission', id: item.id, pendingState: pending,
        note: pending ? '加 --exec 取消这次提交。' : '当前没有待审提交，取消没有意义。',
      }, null, 1));
      return 0;
    }
    if (!pending) {
      adapterOutput.error('当前没有待审提交，已停止（不调用接口）。');
      return 1;
    }

    assertExpectedPublisher(context);
    attempted = true;
    await cancelSubmission(item.id);
    const outcome = await observeWriteResult(async () => confirmedItem(await fetchStatus(item.id), item.id), after => !after.submittedItemRevisionStatus || after.submittedItemRevisionStatus.state === 'CANCELLED');
    const state = outcome.observed?.submittedItemRevisionStatus?.state || null;
    const ok = outcome.code === 0;
    adapterOutput.log(JSON.stringify({ action: 'cancelSubmission', id: item.id, before: pending, after: state, verified: ok, note: ok ? null : '回读仍是待审状态，结果未确认' }, null, 1));
    return outcome.code;
  } catch (e) {
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return attempted ? 3 : 1;
  }
}
