import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 用户评论正文：只有 API 给，控制台只给评分明细，没有完整评论页。
import { fetchReviews, isUnavailable } from '../lib/api.mjs';
import { resolve } from '../lib/registry.mjs';

export async function run(args) {
  try {
    const item = resolve(args.item);
    const limit = Number(args.limit || 50);
    const filter = args.star ? `rating = ${Number(args.star)}` : undefined;
    const list = await fetchReviews(item.id, { pageSize: Math.min(limit, 200), filter });
    adapterOutput.log(JSON.stringify({
      id: item.id,
      name: item.name,
      channel: 'api',
      count: list.length,
      reviews: list.slice(0, limit).map(r => ({
        rating: r.rating ?? null,
        time: r.createTime || null,
        author: r.authorInfo?.displayName || null,
        comment: r.comment || '',
      })),
      source: 'chromewebstore/v2:fetchReviews',
    }, null, 1));
    return 0;
  } catch (e) {
    if (isUnavailable(e)) {
      adapterOutput.error(`评论正文需要 API 授权（${e.code || e.message}）。\n先按 docs/授权配置.md 授权，再用 chrome reviews；控制台没有等价的评论列表。`);
      return 1;
    }
    adapterOutput.error(e.message + (e.hint ? `\n${e.hint}` : ''));
    return 1;
  }
}
