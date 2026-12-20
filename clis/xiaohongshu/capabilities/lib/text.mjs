// 平台规则层：纯函数，无 I/O、无状态，可离线单测。
// 这里的每一条都来自真实失败——标题超长被拒、连续空行发不出去，都不报错只是发不成。

// 小红书标题口径（同 xiaohongshu-mcp pkg/xhsutil CalcTitleLength）：
// 逐 UTF-16 码元计，ASCII 记 1，非 ASCII 记 2，再 (n+1)//2 上取整。20 个全角字正好 20。
export function calcTitleLength(s) {
  if (!s) return 0;
  let units = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp > 0xffff) units += 4;      // 代理对：两个码元，各算 2
    else if (cp < 0x80) units += 1;
    else units += 2;
  }
  return Math.ceil(units / 2);
}

// 平台编辑器不接受连续空行：3 个以上换行压成一个空行，行尾空白清掉。
export function normalizeContent(s) {
  if (!s) return s;
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

// 正文里不该出现的东西：本地绝对路径、内部表名、台账链接。
// 命中即拒绝发布——这类内容一旦发出去就收不回来。
const LEAKS = [
  [/(^|[\s(（])([A-Za-z]:\\|\\\\|\/Users\/|\/home\/)/, '本地绝对路径'],
  [/\b(tbl|fld|rec|bas)[A-Za-z0-9]{10,}\b/, '内部记录 ID'],
  [/my\.feishu\.cn|feishu\.cn\/(docx|base|wiki)/, '内部文档链接'],
];

export function findLeak(text) {
  for (const [re, label] of LEAKS) {
    const m = String(text || '').match(re);
    if (m) return { label, sample: m[0].trim() };
  }
  return null;
}
