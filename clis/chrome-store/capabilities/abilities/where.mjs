import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 连接浏览器：只查调试端口与标签页，不碰业务。
import { PORT, version, targets } from '../lib/cdp.mjs';

export async function run() {
  let v;
  try {
    v = await version();
  } catch (e) {
    adapterOutput.error(`连不上端口 ${PORT}：${e.message}`);
    adapterOutput.error('先确认 launch.ps1 -Profile Store 起过，且没有第二个 Chrome 占用该 profile。');
    return 1;
  }
  const list = await targets();
  const pages = list.filter(t => t.type === 'page');
  const out = {
    port: PORT,
    browser: v.Browser,
    tabs: pages.length,
    devconsole: pages
      .filter(t => t.url.includes('webstore/devconsole'))
      .map(t => ({ title: t.title, url: t.url })),
  };
  adapterOutput.log(JSON.stringify(out, null, 1));
  return 0;
}
