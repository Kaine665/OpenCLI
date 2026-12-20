import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 回滚到旧版本：回滚也要给更高的新版本号，等于"向前滚"。默认 dry-run。
import { rollback, fetchStatus } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';
import { confirmedItem, versionHigher, assertExpectedPublisher } from '../lib/write-state.mjs';
import { observeWriteResult } from '../../../_shared/capabilities/write-result.mjs';

export async function run(args, context) {
  let attempted = false;
  try {
    const item = resolve(args.item);
    if (!args.version || !args['new-version'] || !args.reason) {
      adapterOutput.error('需要 --version <要回到的旧版本> --new-version <回滚后的新版本号，必须高于当前已发布> --reason <原因>');
      return 1;
    }
    const body = { targetCrxVersion: args.version, newVersion: args['new-version'], rollbackReason: args.reason };

    if (!args.exec) {
      adapterOutput.log(JSON.stringify({ dryRun: true, action: 'rollback', id: item.id, body }, null, 1));
      return 0;
    }

    assertExpectedPublisher(context);
    const before = confirmedItem(await fetchStatus(item.id), item.id);
    const current = before?.publishedItemRevisionStatus?.distributionChannels?.map(c => c.crxVersion).filter(Boolean) || [];
    if (!current.length || !current.every(version => versionHigher(args['new-version'], version))) throw new Error('无法确认新版本号高于当前已发布版本。');
    attempted = true;
    await rollback(item.id, body);
    const outcome = await observeWriteResult(async () => confirmedItem(await fetchStatus(item.id), item.id), after => [after.submittedItemRevisionStatus, after.publishedItemRevisionStatus].some(revision => revision?.distributionChannels?.some(channel => channel.crxVersion === args['new-version'])));
    const after = outcome.observed;
    const state = after?.submittedItemRevisionStatus?.state || null;
    const versions = after?.publishedItemRevisionStatus?.distributionChannels?.map(c => c.crxVersion) || null;
    const ok = outcome.code === 0;
    adapterOutput.log(JSON.stringify({ action: 'rollback', id: item.id, submittedState: state, publishedVersions: versions, verified: ok, note: ok ? null : '回读未确认，先跑 chrome status' }, null, 1));
    return outcome.code;
  } catch (e) {
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return attempted ? 3 : 1;
  }
}
