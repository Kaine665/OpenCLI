import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 查登录态：开发者账号是否可用、名下有几个扩展、发布商建没建。
import { Tab } from '../lib/cdp.mjs';
import { urls, waitText } from '../lib/console.mjs';
import { openList, waitItems } from '../lib/items.mjs';

export function observedPublisher(pageUrl, links) {
  const parse = href => {
    try {
      const url = new URL(href);
      if (url.origin !== 'https://chrome.google.com') return null;
      return url.pathname.match(/^\/webstore\/devconsole\/([^/]+)(?:\/|$)/)?.[1] ?? null;
    } catch { return null; }
  };
  const actual = parse(pageUrl);
  const ids = links.filter(href => {
    try { return /^\/webstore\/devconsole\/[^/]+\/[a-z]{32}\//.test(new URL(href).pathname); }
    catch { return false; }
  }).map(parse);
  return actual && ids.length && ids.every(id => id === actual) ? actual : null;
}

export async function run() {
  const tab = await Tab.open();
  try {
    const listText = await openList(tab);
    const pub = listText.match(/已发布\s*(\d+)\s*个扩展程序，上限为\s*(\d+)/);
    const archived = listText.match(/已归档\s*(\d+)/);
    await waitItems(tab);
    const listPage = await tab.eval(`({url:location.href, links:[...document.querySelectorAll('tr a[href], [role=row] a[href]')].filter(a=>a.getClientRects().length).map(a=>a.href)})`);
    const publisherId = observedPublisher(listPage.url, listPage.links);
    if (!publisherId) throw new Error('未从实际内容列表的条目链接确认发布商身份。');

    await tab.go(urls.developer);
    const devText = await waitText(tab, { must: ['开发者账号'] });
    const developerUrl = await tab.eval('location.href');
    if (observedPublisher(developerUrl, listPage.links) !== publisherId) throw new Error('开发者账号页面与实际条目发布商不一致。');
    const publishers = devText.match(/已创建\s*(\d+)\s*个发布商，最多可创建\s*(\d+)/);

    adapterOutput.log(JSON.stringify({
      loggedIn: true,
      identity: publisherId,
      publisherId,
      published: pub ? Number(pub[1]) : null,
      publishedLimit: pub ? Number(pub[2]) : null,
      archived: archived ? Number(archived[1]) : null,
      publishers: publishers ? Number(publishers[1]) : null,
      publishersLimit: publishers ? Number(publishers[2]) : null,
      evidence: '内容列表与个人资料页均可读，未出现登录墙',
    }, null, 1));
    return 0;
  } catch (e) {
    adapterOutput.error('读取失败：' + e.message);
    await tab.dump('whoami-fail', e);
    return 1;
  } finally {
    await tab.close();
  }
}
