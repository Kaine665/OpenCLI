import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 搜索推文：新版 Web App 接口 SearchByRawQuery，支持关键词、语言、时间等 X 搜索操作符；用于选题与同行调研。
import * as x from '../lib/x_api.mjs';
import { parseLimit } from '../lib/input.mjs';
import { tweetLine } from '../lib/format.mjs';

export async function run(args) {
  const keyword = typeof args.keyword === 'string' ? args.keyword.trim() : (args._[0] || '').trim();
  if (!keyword) {
    adapterOutput.error('用法：x search --keyword <词> [--product Top|Latest|Photos|Videos] [--limit 20]');
    return 1;
  }
  let limit;
  try { limit = parseLimit(args.limit); } catch (e) { adapterOutput.error(e.message); return 1; }
  const product = args.product || 'Top';
  if (product === true || !['Top', 'Latest', 'Photos', 'Videos'].includes(String(product))) {
    adapterOutput.error('--product 只能是 Top|Latest|Photos|Videos');
    return 1;
  }
  let tab;
  try {
    tab = await x.openSession();
    const tweets = await x.searchTweets(tab, keyword, { product: String(product), limit });
    adapterOutput.log(`搜索「${keyword}」 product=${product}，请求 ${limit} 条，取到 ${tweets.length} 条：`);
    for (const tw of tweets) adapterOutput.log(tweetLine(tw));
    if (!tweets.length) adapterOutput.log('  (没有取到结果)');
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('search-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}