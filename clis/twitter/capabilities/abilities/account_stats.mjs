import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 账号数据：只读当前登录账号的粉丝数、关注数、推文数与主页信息；缺指标写 null，不写 0。
import * as x from '../lib/x_api.mjs';
import { profileLines } from '../lib/format.mjs';

export async function run() {
  let tab;
  try {
    tab = await x.openSession();
    const me = await x.getOwnProfile(tab);
    for (const line of profileLines(me)) adapterOutput.log(line);
    return 0;
  } catch (e) {
    if (e instanceof x.LoginError) { adapterOutput.error(e.message); return 2; }
    adapterOutput.error('\nfailed  ' + e.message);
    if (tab) { try { adapterOutput.error('现场：' + await tab.dump('account-stats-fail', e)); } catch {} }
    return 1;
  } finally {
    if (tab) await tab.close();
  }
}