import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 文件包：草稿与已发布版本、内容类型、权限、CRX 文件名。
import { Tab } from '../lib/cdp.mjs';
import { urls, waitText } from '../lib/console.mjs';
import { ensureItem } from '../lib/items.mjs';

export async function run(args) {
  const tab = await Tab.open();
  try {
    const item = await ensureItem(tab, args.item);
    await tab.go(urls.item(item.id, 'edit/package'));
    const text = await waitText(tab, { must: ['已发布', 'CRX 文件'] });
    const draft = text.match(/草稿\s*版本\s*(\S+)\s*内容类型\s*(\S+)/);
    const shipped = text.match(/已发布\s*版本\s*(\S+)\s*内容类型\s*(\S+)/);
    // 权限要从「草稿 版本 … 内容类型 … 权限」这一段开始截，否则会吃到左侧导航里的字。
    const perms = text.match(/草稿\s*版本\s*\S+\s*内容类型\s*\S+\s*权限\s*([^]*?)\s*CRX 文件\s*(\S+)/);

    adapterOutput.log(JSON.stringify({
      id: item.id,
      name: item.name,
      draft: draft ? { version: draft[1], type: draft[2] } : null,
      published: shipped ? { version: shipped[1], type: shipped[2] } : null,
      permissions: perms ? perms[1].split(/,\s*/).map(s => s.trim()).filter(Boolean) : null,
      crx: perms ? perms[2] : null,
    }, null, 1));
    return 0;
  } catch (e) {
    adapterOutput.error('读取失败：' + e.message);
    await tab.dump('package-fail', e);
    return 1;
  } finally {
    await tab.close();
  }
}
