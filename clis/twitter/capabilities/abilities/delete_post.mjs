import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 删除推文：只认显式帖子 ID + --exec；先确认是当前账号自己的推文，提交一次后回读消失才算 verified。
import * as cdp from '../lib/cdp.mjs';
import * as x from '../lib/x_api.mjs';
import { parseTweetId } from '../lib/text.mjs';

export async function run(args) {
  const id = parseTweetId(args.id);
  if (!id) {
    adapterOutput.error('用法：x rm --id <推文ID> [--exec]');
    adapterOutput.error('删除只接受明确的推文 ID，不支持按关键词或标题删。');
    return 1;
  }
  if (!args.exec) {
    adapterOutput.log(`将删除推文 ${id}`);
    adapterOutput.log('\n干跑结束。加 --exec 才会真的删除（不可逆）。');
    return 0;
  }
  let tab;
  try {
    tab = await x.openSession();
    const me = await x.getOwnProfile(tab);
    let target;
    try {
      target = await x.getTweetById(tab, id, { retries: 1 });
    } catch (e) {
      adapterOutput.error(`找不到这条推文：${e.message}`);
      return 1;
    }
    if (!target?.author?.screen_name || target.author.screen_name.toLowerCase() !== String(me.screen_name).toLowerCase()) {
      adapterOutput.error(`只能删自己的推文：目标作者是 @${target?.author?.screen_name || '?'}，当前账号 @${me.screen_name}`);
      return 1;
    }
    const visibleBefore = (await x.getUserTweets(tab, me.id, 40).catch(() => [])).some(t => String(t.id) === id);
    try {
      await x.deleteTweet(tab, id);
    } catch (e) {
      adapterOutput.error('\nfailed  ' + e.message);
      adapterOutput.error('  删除请求异常，结果未确认；先别重发，去主页核对。');
      try { adapterOutput.error('现场：' + await tab.dump('delete-post-fail', e)); } catch {}
      return 3;
    }
    adapterOutput.log(`submitted  已提交删除 ${id}，等待回读消失...`);
    let gone = false;
    for (let i = 0; i < 6; i++) {
      try {
        const tw = await x.getTweetById(tab, id, { retries: 1 });
        if (!tw) gone = true;
      } catch (e) {
        if (/已删除|deleted/i.test(e.message || '')) gone = true;
        else if (/不存在或不可见|not found/i.test(e.message || '') && visibleBefore) {
          const recent = await x.getUserTweets(tab, me.id, 40).catch(() => null);
          gone = !!recent && !recent.some(t => String(t.id) === id);
        }
      }
      if (gone) break;
      if (i < 5) await cdp.sleep(2500);
    }
    if (gone) {
      adapterOutput.log(`\nverified  推文 ${id} 已从回读中消失（账号 @${me.screen_name}）`);
      return 0;
    }
    adapterOutput.log(`\nsubmitted  删除请求已提交，但回读仍可见（可能尚未生效）；先别重发，稍后手工核对。`);
    return 3;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('delete-post-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}
