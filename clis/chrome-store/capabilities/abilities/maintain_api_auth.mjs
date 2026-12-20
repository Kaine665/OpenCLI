import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { fetchStatus, publisherId } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';

export async function run(args, context) {
  const item = resolve(args.item);
  const publisher = publisherId();
  if (publisher !== context.session?.['expected-identity']) throw new Error('API 发布商与已登记的目标发布商不一致。');
  const status = await fetchStatus(item.id, { forceRefresh: true });
  const state = status?.submittedItemRevisionStatus?.state || status?.publishedItemRevisionStatus?.state;
  if (status?.itemId !== item.id || !state) throw new Error('新令牌未能确认目标条目的实际审核或发布状态。');
  adapterOutput.log(JSON.stringify({
    channel: 'api',
    authenticated: true,
    tokenRefreshed: true,
    publisherId: publisher,
    itemId: item.id,
    state,
    verifiedAt: new Date().toISOString(),
  }, null, 2));
  return 0;
}
