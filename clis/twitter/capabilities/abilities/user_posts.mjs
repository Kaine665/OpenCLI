import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 用户推文：读指定用户（可查别人）的公开推文列表；与 list_posts（只查自己）区分。
import * as x from '../lib/x_api.mjs';
import { parseUserInput } from '../lib/text.mjs';
import { parseLimit } from '../lib/input.mjs';
import { tweetLine } from '../lib/format.mjs';

export async function run(args) {
  const input = args._[0] || (typeof args.id === 'string' ? args.id : '') || (typeof args.handle === 'string' ? args.handle : '');
  const parsed = parseUserInput(input);
  if (!parsed) {
    adapterOutput.error('用法：x user-posts <@handle|user_id> [--limit 20]');
    return 1;
  }
  let limit;
  try { limit = parseLimit(args.limit); } catch (e) { adapterOutput.error(e.message); return 1; }
  let tab;
  try {
    tab = await x.openSession();
    const u = parsed.kind === 'id'
      ? await x.getUserByRestId(tab, parsed.value)
      : await x.getUserByScreenName(tab, parsed.value);
    if (!u) { adapterOutput.error(`读不到用户 ${input}（不存在、被冻结或不可见）`); return 1; }
    const tweets = await x.getUserTweets(tab, u.id, limit);
    adapterOutput.log(`@${u.screen_name}（${u.name || '无名'}）的推文（请求 ${limit} 条，取到 ${tweets.length} 条）：`);
    for (const tw of tweets) adapterOutput.log(tweetLine(tw));
    if (!tweets.length) adapterOutput.log('  (没有取到推文)');
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('user-posts-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}