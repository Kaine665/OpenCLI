import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 灰度百分比：调高已发布版本的部署比例，不触发重新审核。默认 dry-run。
import { setDeployPercentage, fetchStatus } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';
import { confirmedItem, assertExpectedPublisher } from '../lib/write-state.mjs';
import { observeWriteResult } from '../../../_shared/capabilities/write-result.mjs';

export async function run(args, context) {
  let attempted = false;
  try {
    const item = resolve(args.item);
    const pct = Number(args.percent);
    if (typeof args.percent !== 'string' || !/^\d+$/.test(args.percent) || !Number.isInteger(pct) || pct < 0 || pct > 100) {
      adapterOutput.error('--percent 必须是 0–100 的整数');
      return 1;
    }
    if (!args.exec) {
      adapterOutput.log(JSON.stringify({ dryRun: true, action: 'setPublishedDeployPercentage', id: item.id, deployPercentage: pct }, null, 1));
      return 0;
    }
    assertExpectedPublisher(context);
    const before = confirmedItem(await fetchStatus(item.id), item.id);
    if (!before?.publishedItemRevisionStatus?.distributionChannels?.length) throw new Error('未确认当前已发布版本及部署状态。');
    attempted = true;
    await setDeployPercentage(item.id, pct);
    const outcome = await observeWriteResult(async () => confirmedItem(await fetchStatus(item.id), item.id), after => after.publishedItemRevisionStatus?.distributionChannels?.some(c => c.deployPercentage === pct));
    const after = outcome.observed;
    const now = after?.publishedItemRevisionStatus?.distributionChannels?.map(c => c.deployPercentage) || null;
    const ok = outcome.code === 0;
    adapterOutput.log(JSON.stringify({ action: 'setPublishedDeployPercentage', id: item.id, requested: pct, current: now, verified: ok, note: ok ? null : '回读未确认' }, null, 1));
    return outcome.code;
  } catch (e) {
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return attempted ? 3 : 1;
  }
}
