import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 连接浏览器：确认调试端口可达，并列出当前标签页。
import * as cdp from '../lib/cdp.mjs';

export async function run() {
  let v;
  try {
    v = await cdp.version();
  } catch (e) {
    adapterOutput.error(`连不上端口 ${cdp.PORT}：${e.message}`);
    adapterOutput.error('先确认 launch.ps1 -Profile Publish 起过，且没有第二个 Chrome 占用该 profile。');
    return 1;
  }
  adapterOutput.log(`端口 ${cdp.PORT} 可达`);
  adapterOutput.log(`浏览器 ${v.Browser || '(未知)'}`);

  const ts = await cdp.targets();
  const pages = ts.filter(t => t.type === 'page');
  if (!pages.length) {
    adapterOutput.log('当前没有打开的页面标签');
    return 0;
  }
  const zhihu = pages.filter(p => /zhihu\.com/.test(p.url || ''));
  adapterOutput.log(`标签页 ${pages.length} 个（其中知乎 ${zhihu.length} 个）：`);
  for (const p of pages) adapterOutput.log(`  - ${(p.title || '(无标题)').slice(0, 40)}  ${p.url.slice(0, 90)}`);
  return 0;
}
