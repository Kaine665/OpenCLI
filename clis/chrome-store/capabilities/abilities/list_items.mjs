import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 内容列表：名称、版本、类型、时间、评分、用户数、状态，带条目 ID。
// 读到的条目同时写进本地缓存，API 命令靠它把名称解析成 ID，不必再开浏览器。
import { Tab } from '../lib/cdp.mjs';
import { openList, waitItems } from '../lib/items.mjs';
import { writeRegistry } from '../lib/registry.mjs';

export async function run() {
  const tab = await Tab.open();
  try {
    await openList(tab);
    const items = await waitItems(tab);
    if (!items.length) {
      adapterOutput.error('列表页没有解析到条目，页面结构可能变了');
      await tab.dump('list-fail', new Error('no rows'));
      return 1;
    }
    writeRegistry(items.map(({ id, name, version, status }) => ({ id, name, version, status })));
    adapterOutput.log(JSON.stringify(items, null, 1));
    return 0;
  } finally {
    await tab.close();
  }
}
