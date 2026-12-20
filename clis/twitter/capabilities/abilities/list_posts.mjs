import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查看我的推文：只读当前登录账号自己的推文，供发布回读与台账核对；支持分页。
import * as x from '../lib/x_api.mjs';
import { parseLimit } from '../lib/input.mjs';
import { tweetLine } from '../lib/format.mjs';

export async function run(args) {
  let limit;
  try { limit = parseLimit(args.limit); } catch (e) { adapterOutput.error(e.message); return 1; }
  let tab;
  try {
    tab = await x.openSession();
    const me = await x.getOwnProfile(tab);
    const tweets = await x.getUserTweets(tab, me.id, limit);
    adapterOutput.log(`@${me.screen_name} 的推文（请求 ${limit} 条，取到 ${tweets.length} 条）：`);
    for (const tw of tweets) adapterOutput.log(tweetLine(tw));
    if (!tweets.length) adapterOutput.log('  (没有取到推文)');
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('list-posts-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}