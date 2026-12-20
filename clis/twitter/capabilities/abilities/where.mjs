import { join } from 'node:path';
import { homedir } from 'node:os';
import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 连接浏览器：确认 X 的 CDP 端口可达并列出当前标签页。只读本机端口，不导航、不读 Cookie。
import * as cdp from '../lib/cdp.mjs';

export async function run() {
  try {
    const v = await cdp.version();
    const list = await cdp.targets();
    const pages = list.filter(t => t.type === 'page');
    adapterOutput.log(`端口 ${cdp.PORT} 可达：${v.Browser || '未知浏览器'}`);
    adapterOutput.log(`  WebSocket：${v.webSocketDebuggerUrl || '?'}`);
    adapterOutput.log(`  页面 ${pages.length} 个：`);
    for (const p of pages.slice(0, 20)) adapterOutput.log(`    - ${p.title || '(无题)'}  ${p.url}`);
    const profile = process.env.X_PROFILE || join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'MarketingAutomation', 'Browser', 'Overseas');
    adapterOutput.log(`  profile：${profile}`);
    return 0;
  } catch (e) {
    adapterOutput.error(`端口 ${cdp.PORT} 不可达：${e.message}`);
    adapterOutput.error('先启动专用浏览器（launch.ps1），或用 X_CDP_PORT 指定端口。');
    return 1;
  }
}