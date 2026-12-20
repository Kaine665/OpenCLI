// 输出格式化：只做字符串整理，不碰网络与文件。
export function oneLine(s, max = 120) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

export function num(v) {
  return v === null || v === undefined ? 'null' : String(v);
}

export function tweetLine(tw) {
  const who = tw.author?.screen_name ? '@' + tw.author.screen_name : '?';
  const m = tw.metrics || {};
  const metrics = `赞 ${num(m.likes)} 转 ${num(m.retweets)} 评 ${num(m.replies)} 阅 ${num(m.views)}`;
  const tag = tw.is_quote ? ' [引用]' : '';
  return `${tw.id}  ${tw.created_at || '?'}  ${who}${tag}  ${metrics}\n    ${oneLine(tw.text, 140)}`;
}

export function profileLines(u) {
  return [
    `${u.name || '(无名)'}  @${u.screen_name || '?'}  user_id ${u.id || 'null'}`,
    `  粉丝 ${num(u.followers_count)}  关注 ${num(u.following_count)}  推文 ${num(u.tweet_count)}  喜欢 ${num(u.likes_count)}  列表 ${num(u.listed_count)}`,
    `  蓝标 ${num(u.is_blue_verified)}  认证 ${num(u.verified)}  加入 ${u.created_at || 'null'}`,
    `  简介：${u.description ? oneLine(u.description, 200) : '(空)'}`,
    `  主页：https://x.com/${u.screen_name || ''}${u.url ? `  链接：${u.url}` : ''}${u.location ? `  地点：${u.location}` : ''}`,
  ];
}