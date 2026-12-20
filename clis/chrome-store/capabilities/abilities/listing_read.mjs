import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 商品详情：标题、摘要、说明、类别、语言、截图数。
// 标题/摘要/类别/语言在页面上是静态展示（自定义下拉，不是原生 select），只能按文案标签取。
import { Tab } from '../lib/cdp.mjs';
import { urls, waitText } from '../lib/console.mjs';
import { ensureItem } from '../lib/items.mjs';

export async function run(args) {
  const tab = await Tab.open();
  try {
    const item = await ensureItem(tab, args.item);
    await tab.go(urls.item(item.id, 'edit/listing'));
    const text = await waitText(tab, { must: ['软件包中的标题', '类别', '语言'] });

    const pair = text.match(/软件包中的标题\s*(.+?)\s*软件包中的摘要\s*(.+?)\s*说明/);
    const cat = text.match(/类别\s*(?:类别\s*)*([^\s]+)\s*语言/);
    const lang = text.match(/语言\s*(?:语言\s*)*([^\s]+)\s*指定您的内容/);
    const desc = await tab.eval(`(() => { const t = [...document.querySelectorAll('textarea')].sort((a, b) => b.value.length - a.value.length)[0]; return t ? { len: t.value.length, head: t.value.slice(0, 40) } : null; })()`);
    const shots = await tab.eval(`(() => { const u = document.querySelector('[data-image-upload-type="4"]'); return u ? u.querySelectorAll('.UqOkVe').length : null; })()`).catch(() => null);

    adapterOutput.log(JSON.stringify({
      id: item.id,
      name: item.name,
      title: pair ? pair[1] : null,
      summary: pair ? pair[2] : null,
      descriptionLength: desc ? desc.len : null,
      descriptionHead: desc ? desc.head : null,
      category: cat ? cat[1] : null,
      language: lang ? lang[1] : null,
      screenshots: shots === null ? 'unknown' : shots,
    }, null, 1));
    return 0;
  } catch (e) {
    adapterOutput.error('读取失败：' + e.message);
    await tab.dump('listing-fail', e);
    return 1;
  } finally {
    await tab.close();
  }
}
