import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 单帖数据：浏览、点赞、转推、回复、书签、引用计数；与 post_detail 共用底层接口。
import * as x from '../lib/x_api.mjs';
import { parseTweetId } from '../lib/text.mjs';
import { num } from '../lib/format.mjs';

export async function run(args) {
  const id = parseTweetId(args.id);
  if (!id) {
    adapterOutput.error('用法：x stats --id <推文ID|链接>');
    return 1;
  }
  let tab;
  try {
    tab = await x.openSession();
    const { focal } = await x.getTweetDetail(tab, id);
    if (!focal) { adapterOutput.error(`读不到推文 ${id}（可能已删除、受保护或登录态失效）`); return 1; }
    const m = focal.metrics || {};
    adapterOutput.log(`推文 ${focal.id}  @${focal.author?.screen_name || '?'}  ${focal.created_at || 'null'}  ${focal.url}`);
    adapterOutput.log(`  浏览 ${num(m.views)}  点赞 ${num(m.likes)}  转推 ${num(m.retweets)}  回复 ${num(m.replies)}  引用 ${num(m.quotes)}  书签 ${num(m.bookmarks)}`);
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('post-stats-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}