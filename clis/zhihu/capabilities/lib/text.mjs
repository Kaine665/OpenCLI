// 平台规则层：纯函数，无 I/O、无状态，可离线单测。
// 知乎与小红书的差别：文章有标题且上限宽得多，正文支持空行，所以这里不压缩段落。

// 知乎文章标题上限先按 100 字处理（真机确认前不作硬保证）。
// 知乎的计数口径是字符数：中文一个字算 1，与小红书「全角算 2」不是一回事。
export const TITLE_MAX = 100;

export function calcTitleLength(s) {
  return [...String(s || '')].length;
}

// 只做清理，不改段落结构：去掉行尾空白、把 4 个以上连续换行压成 2 个、去首尾空行。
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

// ── HTML 互转：知乎的草稿/发布接口收的是 HTML 正文 ─────────────────────
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 正文 → <p> 段落。空行分段，段内换行转 <br>，与知乎编辑器自己产生的结构一致。
export function toZhihuHtml(text) {
  const paras = normalizeContent(String(text || '')).split(/\n{2,}/);
  return paras.filter(p => p.trim()).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
}

// HTML → 纯文本，用于回读比对。只去掉标签、把块级边界还原成换行。
// 知乎存进去后会把引号等转成数字实体（&#34;），不还原就会误判成「内容不一致」。
export function htmlToPlain(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// 比对口径：去掉所有空白再比，避免段落/空格差异误报。
export const squash = s => String(s || '').replace(/\s+/g, '');
