// 指标页的读取：三个页面各自的解析，供 metrics 在 API 不可用时回退。
import { urls, waitText, rangeOf, labeledNumber, labeledDelta } from './console.mjs';

function stateOf(text, label) {
  const i = text.indexOf(label);
  if (i < 0) return 'unknown';
  const seg = text.slice(i, i + 260).split('导出为 CSV')[0];
  return seg.includes('没有可显示的数据') ? 'empty' : 'has-data';
}

export async function readInstalls(tab, id) {
  await tab.go(urls.analytics(id, 'installs'));
  const text = await waitText(tab, { must: ['卸载次数（按地区）', '日期范围'] });
  return {
    installs: labeledNumber(text, '安装次数'),
    uninstalls: labeledNumber(text, '卸载次数'),
    installsDelta: labeledDelta(text, '安装次数'),
    uninstallsDelta: labeledDelta(text, '卸载次数'),
    range: rangeOf(text),
    breakdown: {
      installsByRegion: stateOf(text, '安装量（按区域）'),
      installsByLanguage: stateOf(text, '安装量（按语言）'),
      installsByOS: stateOf(text, '安装量（按操作系统）'),
    },
  };
}

export async function readImpressions(tab, id) {
  await tab.go(urls.analytics(id, 'impressions'));
  const text = await waitText(tab, { must: ['Chrome 应用商店中的总展示次数', '按媒介统计的网页浏览量', '日期范围'] });
  return {
    pageViews: labeledNumber(text, '网页浏览量'),
    impressions: labeledNumber(text, 'Chrome 应用商店中的总展示次数'),
    pageViewsDelta: labeledDelta(text, '网页浏览量'),
    impressionsDelta: labeledDelta(text, 'Chrome 应用商店中的总展示次数'),
    range: rangeOf(text),
    breakdown: {
      byCampaign: stateOf(text, '按广告系列统计的网页浏览量'),
      bySource: stateOf(text, '按来源统计的网页浏览量'),
      byMedium: stateOf(text, '按媒介统计的网页浏览量'),
    },
  };
}

export async function readUsers(tab, id) {
  await tab.go(urls.analytics(id, 'users'));
  const text = await waitText(tab, { must: ['已启用与已停用', '每日用户数（按产品版本）', '日期范围'] });
  const m = text.match(/每周用户数\s*([\d,]+)\s*当前周期的每周用户数平均值\s*(-?[\d.]+%)/);
  return {
    users7d: m ? Number(m[1].replace(/,/g, '')) : null,
    users7dDelta: m ? m[2] : null,
    range: rangeOf(text),
    breakdown: {
      byRegion: stateOf(text, '每周用户数（按地区）'),
      byLanguage: stateOf(text, '每周用户数（按语言）'),
      byOS: stateOf(text, '每周用户数（按操作系统）'),
    },
  };
}
