import { expectedIdentity } from '../../../_shared/capabilities/identity.mjs';
// 商店后台的地址与通用解析。平台知识集中在这里，能力文件只管流程。
export const PUBLISHER = process.env.STORE_PUBLISHER || expectedIdentity('chrome') || '';
export const ROOT = `https://chrome.google.com/webstore/devconsole/${PUBLISHER}`;

export const urls = {
  list: ROOT,
  developer: `${ROOT}/developer`,
  notifications: `${ROOT}/notifications`,
  item: (id, section = 'edit') => `${ROOT}/${id}/${section}`,
  analytics: (id, kind) => `${ROOT}/${id}/analytics/${kind}`,
  ratings: id => `${ROOT}/${id}/ratings`,
};

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// 主区域文字：页面结构变过几次，main 找不到就退回 body。
export const mainText = tab =>
  tab.eval(`(() => { const m = document.querySelector('main'); return (m ? m.innerText : document.body.innerText).replace(/\\s+/g, ' '); })()`);

export function checkIdentityChallenge(text) {
  if (/Google\s*需要验证您的身份|请重新登录以继续使用\s*Chrome\s*应用商店|Google needs to verify (?:your identity|it(?:'|’)s you)|sign in again to continue (?:using|to) (?:the )?Chrome Web Store/i.test(text)) {
    const error = new Error('Google 要求重新验证商店后台身份，请在 Store profile 完成身份验证。API 授权可通过 chrome api-auth 单独检查。');
    error.code = 'CONSOLE_REAUTH_REQUIRED';
    throw error;
  }
}

// 等页面"长完"再取数：必须字都出现，且文本连续 stable 毫秒不变。
// 商店后台的图表是懒加载的——标签先到、占位文案后到，只看标签会读到半截页面。
export async function waitText(tab, { must = [], timeout = 30000, stable = 900, interval = 300 } = {}) {
  const end = Date.now() + timeout;
  let last = '';
  let stableSince = 0;
  while (Date.now() < end) {
    const text = await mainText(tab).catch(() => null);
    if (text !== null) {
      checkIdentityChallenge(text);
      const ready = must.every(k => text.includes(k));
      if (ready && text === last) {
        if (!stableSince) stableSince = Date.now();
        if (Date.now() - stableSince >= stable) return text;
      } else {
        stableSince = 0;
      }
      last = text;
    }
    await sleep(interval);
  }
  const where = await tab.eval('location.href').catch(() => '?');
  throw new Error(`等待页面稳定超时（${timeout}ms）：${where}；最后长度 ${last.length}`);
}

// 页面自己给出的日期区间，取不到就返回 null，绝不自己算一个日期顶上。
export function rangeOf(text) {
  const m = text.match(/(\d{4}年\d{1,2}月\d{1,2}日)\s*至\s*(\d{4}年\d{1,2}月\d{1,2}日)/);
  return m ? { from: m[1], to: m[2] } : null;
}

// 「安装次数 1,234 0.00%」这种结构：标签后第一个数字就是当前值。
export function labeledNumber(text, ...labels) {
  for (const label of labels) {
    const m = text.match(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*([\\d,]+)'));
    if (m) return Number(m[1].replace(/,/g, ''));
  }
  return null;
}

// 同比/环比那一栏，形如 0.00% 或 -12.34%；没有就 null。
export function labeledDelta(text, ...labels) {
  for (const label of labels) {
    const m = text.match(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*([\\d,]+)\\s*(-?\\d+(?:\\.\\d+)?%)'));
    if (m) return m[2];
  }
  return null;
}
