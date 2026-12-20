import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查登录态：打开 x.com/home，确认已登录并取当前账号昵称、@handle、user_id。
// 未登录返回 2；不看头像之类模糊标志，以页面桥 + 主页接口返回为准。
import * as cdp from '../lib/cdp.mjs';
import * as x from '../lib/x_api.mjs';

export async function run(args = {}) {
  let tab;
  try {
    tab = await x.openSession();
    const me = await x.getOwnProfile(tab);
    if (!me.id) throw new Error('未取得实际账号 ID');
    if (args.json) { adapterOutput.log(JSON.stringify({loggedIn:true,identity:String(me.id),name:me.name,handle:me.screen_name})); return 0; }
    adapterOutput.log(`已登录：${me.name || '(无名)'}  @${me.screen_name}`);
    adapterOutput.log(`  user_id ${me.id}`);
    adapterOutput.log(`  粉丝 ${me.followers_count ?? 'null'}  关注 ${me.following_count ?? 'null'}  推文 ${me.tweet_count ?? 'null'}`);
    adapterOutput.log(`  主页 https://x.com/${me.screen_name}`);
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) {
      adapterOutput.error(e.message);
      return 2;
    }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('whoami-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}
