// 平台规则层：纯函数，无 I/O、无状态，可离线单测。
// X 的加权字数口径参考 twitter-cli（Apache-2.0）的 twitter-text v3 实现：
// 拉丁字符 1，CJK/全角/emoji 2，URL 统一按 23 计；超过 280 走 CreateNoteTweet。

export const STANDARD_TWEET_WEIGHT_LIMIT = 280;
export const MAX_IMAGES = 4;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

const TRANSFORMED_URL_LENGTH = 23;
const WEIGHT_ONE_RANGES = [
  [0x0000, 0x10ff],
  [0x2000, 0x200d],
  [0x2010, 0x201f],
  [0x2032, 0x2037],
];

const COMMON_TLDS = (
  'com|org|net|edu|gov|mil|int|io|co|ai|app|dev|me|tv|gg|xyz|info|biz|tech|cloud|' +
  'news|live|shop|store|site|online|blog|page|link|so|sh|to|ly|gl|be|de|uk|fr|jp|' +
  'cn|kr|ca|au|in|br|es|it|nl|se|ch|ru|pl|tw|hk|sg|eu|us|nz|id|vn|th|mx|ar|cl|za|' +
  'pro|club|top|icu|vip|cc|fm|im|is|la|vc|ws|ag|am|at|cz|dk|fi|gr|hu|ie|il|no|pt|' +
  'ro|sk|tr|ua|ac|pub|run|bot|fun|wtf|lol|new|now|one|art|inc|nyc|ooo|tel|xxx'
);
const PROTOCOL_URL = String.raw`(?<![\w@])https?://[^\s<>{}\[\]"']+`;
const BARE_URL = String.raw`(?<![\w@/.#])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:${COMMON_TLDS}|xn--[a-z0-9-]{2,59})(?![\w@])(?::\d{1,5})?(?:[/?#][^\s<>{}\[\]"']*)?`;
const URL_RE = new RegExp(`(?:${PROTOCOL_URL}|${BARE_URL})`, 'gi');
const TRAILING_URL_PUNCTUATION = ".,!?:;'\"";

const EMOJI_BASE_RANGES = [
  [0x2190, 0x21ff],
  [0x2300, 0x23ff],
  [0x25aa, 0x25fe],
  [0x2600, 0x27bf],
  [0x2934, 0x2935],
  [0x2b05, 0x2b55],
  [0x1f000, 0x1faff],
  [0x1fc00, 0x1ffff],
];
const EMOJI_BASES = new Set([0x203c, 0x2049, 0x2122, 0x2139, 0x3030, 0x303d, 0x3297, 0x3299]);
const TEXT_DEFAULT_EMOJI_BASES = new Set([0x00a9, 0x00ae]);

function trimUrlEnd(url) {
  let end = url.length;
  while (end) {
    const prev = end;
    while (end && TRAILING_URL_PUNCTUATION.includes(url[end - 1])) end--;
    for (const [opening, closing] of [['(', ')'], ['[', ']'], ['{', '}']]) {
      while (end && url[end - 1] === closing) {
        const part = url.slice(0, end);
        let opens = 0, closes = 0;
        for (const ch of part) { if (ch === opening) opens++; else if (ch === closing) closes++; }
        if (closes <= opens) break;
        end--;
      }
    }
    if (end === prev) break;
  }
  return end;
}

function urlSpans(text) {
  const out = [];
  URL_RE.lastIndex = 0;
  let m;
  while ((m = URL_RE.exec(text)) !== null) {
    const end = m.index + trimUrlEnd(m[0]);
    if (end > m.index) out.push([m.index, end]);
    if (m[0].length === 0) URL_RE.lastIndex++;
  }
  return out;
}

function isEmojiBase(cp) {
  return EMOJI_BASES.has(cp) || EMOJI_BASE_RANGES.some(([a, b]) => a <= cp && cp <= b);
}

function consumeEmojiSuffix(text, index, limit) {
  while (index < limit) {
    const cp = text.codePointAt(index);
    if (cp === 0xfe0e || cp === 0xfe0f || (0x1f3fb <= cp && cp <= 0x1f3ff) || (0xe0020 <= cp && cp <= 0xe007f)) index++;
    else break;
  }
  return index;
}

function emojiSequenceEnd(text, index, limit) {
  const cp = text.codePointAt(index);
  const ch = text[index];

  if ('#*0123456789'.includes(ch)) {
    let cursor = index + 1;
    if (cursor < limit && text.codePointAt(cursor) === 0xfe0f) cursor++;
    if (cursor < limit && text.codePointAt(cursor) === 0x20e3) return cursor + 1;
    return null;
  }
  if (0x1f1e6 <= cp && cp <= 0x1f1ff) {
    if (index + 1 < limit) {
      const next = text.codePointAt(index + 1);
      if (0x1f1e6 <= next && next <= 0x1f1ff) return index + 2;
    }
    return index + 1;
  }
  if (TEXT_DEFAULT_EMOJI_BASES.has(cp)) {
    if (index + 1 < limit && text.codePointAt(index + 1) === 0xfe0f) {
      return consumeEmojiSuffix(text, index + 2, limit);
    }
    return null;
  }
  if (!isEmojiBase(cp)) return null;
  let cursor = consumeEmojiSuffix(text, index + 1, limit);
  while (cursor + 1 < limit && text.codePointAt(cursor) === 0x200d) {
    const next = text.codePointAt(cursor + 1);
    if (!isEmojiBase(next)) break;
    cursor = consumeEmojiSuffix(text, cursor + 2, limit);
  }
  return cursor;
}

function characterWeight(cp) {
  return WEIGHT_ONE_RANGES.some(([a, b]) => a <= cp && cp <= b) ? 1 : 2;
}

function weightedSegment(text, start, end) {
  let weight = 0;
  let index = start;
  while (index < end) {
    const emojiEnd = emojiSequenceEnd(text, index, end);
    if (emojiEnd !== null) {
      weight += 2;
      index = emojiEnd;
      continue;
    }
    const cp = text.codePointAt(index);
    weight += characterWeight(cp);
    index += cp > 0xffff ? 2 : 1;
  }
  return weight;
}

export function tweetWeightedLength(input) {
  const text = String(input ?? '').normalize('NFC');
  let weight = 0;
  let cursor = 0;
  for (const [start, end] of urlSpans(text)) {
    weight += weightedSegment(text, cursor, start);
    weight += TRANSFORMED_URL_LENGTH;
    cursor = end;
  }
  return weight + weightedSegment(text, cursor, text.length);
}

export function tweetCreateRoute(text) {
  const weighted = tweetWeightedLength(text);
  return {
    operation: weighted > STANDARD_TWEET_WEIGHT_LIMIT ? 'CreateNoteTweet' : 'CreateTweet',
    weighted,
  };
}

export function normalizeTweetText(s) {
  return String(s ?? '').replace(/\r\n?/g, '\n').trim();
}

// 从推文 ID 或链接里取显式推文 ID。支持 x.com/twitter.com/…/status/<id> 与裸 ID。
export function parseTweetId(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (/^\d{5,25}$/.test(raw)) return raw;
  const m = raw.match(/(?:x\.com|twitter\.com)\/(?:[^/?#]+|i)\/status\/(\d{5,25})/i)
    || raw.match(/\/status\/(\d{5,25})(?:[/?#]|$)/i);
  return m ? m[1] : null;
}

// 用户输入：@handle、裸 handle、x.com/<handle> 链接或数字 user_id。
export function parseUserInput(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (/^\d{1,25}$/.test(raw)) return { kind: 'id', value: raw };
  const urlMatch = raw.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i);
  const candidate = urlMatch ? urlMatch[1] : raw.replace(/^@/, '');
  if (/^[A-Za-z0-9_]{1,15}$/.test(candidate) && !['home', 'explore', 'search', 'i'].includes(candidate.toLowerCase())) {
    return { kind: 'handle', value: candidate };
  }
  return null;
}

export function imageExtension(path) {
  const name = String(path ?? '').toLowerCase().split(/[\\/]/).pop() || '';
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1) : '';
}

export function imageMime(path) {
  const ext = imageExtension(path);
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  return null;
}

// 校验单张图片的元信息（不碰文件系统，调用方传入 size）。
export function validateImageMeta(path, size) {
  const ext = imageExtension(path);
  const mime = imageMime(path);
  if (!IMAGE_EXTENSIONS.includes(ext) || !mime) return `不支持的图片格式：${ext || '(无后缀)'}（支持 jpg/jpeg/png/gif/webp）`;
  if (!Number.isFinite(size) || size <= 0) return `图片为空或无法读取：${path}`;
  if (size > IMAGE_MAX_BYTES) return `图片超过 5 MB：${path}（${(size / 1024 / 1024).toFixed(1)} MB）`;
  return null;
}

export function validateImagePaths(paths = []) {
  if (paths.length > MAX_IMAGES) return `图片最多 ${MAX_IMAGES} 张，当前 ${paths.length} 张`;
  return null;
}

// 正文里不该出现的东西：本地绝对路径、内部表名、台账链接。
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

export const squash = s => String(s || '').replace(/\s+/g, '');