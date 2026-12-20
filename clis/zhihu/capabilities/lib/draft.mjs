// 稿子读取：两种类型的稿子格式不一样，读法集中在这里，能力文件不再各写一遍。
//   回答：整份文件都是正文，没有标题（知乎的回答本身没有标题）
//   文章：第一处 # 开头的行为标题，其余为正文
import { readFileSync } from 'node:fs';
import { normalizeContent } from './text.mjs';

export function loadAnswerBody(file) {
  let lines = readFileSync(file, 'utf8').split(/\r?\n/);
  // 回答没有标题。稿子若带了 # 开头的首行（从文章稿复用来的），当标题提示丢掉，不进正文。
  if (lines[0] && lines[0].trim().startsWith('#')) lines = lines.slice(1);
  const body = normalizeContent(lines.join('\n').trim());
  if (!body) throw new Error('稿子是空的');
  return { body };
}

export function loadArticleDraft(file) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const i = lines.findIndex(l => l.trim().startsWith('#'));
  if (i === -1) throw new Error('文章稿子缺少标题行（需以 # 开头）');
  const title = lines[i].replace(/^#+\s*/, '').trim();
  if (!title) throw new Error('标题为空');
  const body = normalizeContent(lines.slice(i + 1).join('\n').trim());
  if (!body) throw new Error('正文是空的');
  return { title, body };
}
