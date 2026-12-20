import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// X（Twitter）API 适配层：登录态检查、GraphQL 调用、响应归一化、媒体上传。
// 传输走专用 profile 的 CDP 标签页：页面只负责带登录态 fetch，登录态不离开 profile。
// 接口与参数参考：
//   - https://github.com/jackwener/twitter-cli (Apache-2.0)
//   - https://github.com/fa0311/twitter-openapi 的 src/config/placeholder.json (queryId / features)
//   - https://github.com/Lqm1/x-client-transaction-id (MIT, X-Client-Transaction-Id 生成)
import { readFileSync } from 'node:fs';
import * as cdp from './cdp.mjs';
import { tweetCreateRoute, squash } from './text.mjs';

export const HOME = 'https://x.com/home';
export const PUBLIC_BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

export class LoginError extends Error {}

// 仅用于拉取公开静态文件（placeholder.json、x.com/i/jf/、ondemand 脚本）。
// 默认走本机代理 7890，代理不可用时退回直连。
async function bootstrapFetch(url, opts = {}) {
  const { fetch: ufetch, ProxyAgent } = await import('upa-undici');
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || 'http://127.0.0.1:7890';
  try {
    const agent = new ProxyAgent(proxy);
    return await ufetch(url, { ...opts, dispatcher: agent, signal: AbortSignal.timeout(opts.timeoutMs || 15000) });
  } catch {
    return await ufetch(url, { ...opts, signal: AbortSignal.timeout(opts.timeoutMs || 15000) });
  }
}

let transactionPromise = null;
let txInstance = null;

// 初始化 transaction id 生成器（页面公开脚本文档 + 公开 ondemand 脚本，不读账号登录态）。
async function getTransaction() {
  if (!transactionPromise) {
    transactionPromise = (async () => {
      const { fetchXDocument, ClientTransaction } = await import('x-client-transaction-id');
      const prevFetch = globalThis.fetch;
      globalThis.fetch = (url, opts = {}) => bootstrapFetch(String(url), opts);
      try {
        const document = await fetchXDocument();
        txInstance = await ClientTransaction.create(document);
      } finally {
        globalThis.fetch = prevFetch;
      }
      return txInstance;
    })();
  }
  return transactionPromise;
}

export async function transactionId(method, path) {
  const tx = await getTransaction();
  return tx.generateTransactionId(String(method).toUpperCase(), path);
}

// 内置 queryId 回退表（来源：twitter-cli / fa0311 placeholder.json，2026-12 快照）。
export const FALLBACK_QUERY_IDS = {
  UserByScreenName: 'AMIBMjtxEEATh4z8V9GtRg',
  UserByRestId: 'mxaYWwt52eAb6OAzYHMVzg',
  UserTweets: '7_KBXBpG0zBPRN6UCIV0-w',
  TweetDetail: 'dQDdKtt882nl-Km98FJGSQ',
  TweetResultByRestId: 'U8lc5aomF5krJzZ9vJ9wxg',
  SearchTimeline: 'vLHjqbDv7TPFMBkIIO1nOA',
  CreateTweet: 'wR5Z_lEibLvkew3tF9w-Sg',
  CreateNoteTweet: '_eeuQKX1-VyRP_ROM-GN7g',
  DeleteTweet: 'nxpZCY2K-I6QoFHAHeojFQ',
};

// 新版 X Web App（Vite/Relay）搜索接口。placeholder 暂未收录，抓包自 2026-12-18 搜索页；
// 请求头与旧版一致，仅 host 改为 api.x.com/graphql、变量内嵌 feature 开关。
const SEARCH_BY_RAW_QUERY = {
  queryId: 'dssCKu4Iz8fboWH4Gr97cw',
  relayVars: {
    '__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider': true,
    '__relay_internal__pv__xclientsfeaturestweetcomponentssupplementaryframeenabledrelayprovider': false,
    '__relay_internal__pv__replydownvoteenabledrelayprovider': false,
    '__relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider': false,
    '__relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider': true,
    '__relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider': true,
    '__relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider': true,
    '__relay_internal__pv__brandpartnerlabelenabledrelayprovider': false,
    '__relay_internal__pv__brandpartnerreviewenabledrelayprovider': false,
    '__relay_internal__pv__xclientsfeaturestweetcomponentsmediavideochaptersfetchenabledrelayprovider': false,
    '__relay_internal__pv__composerv2enabledrelayprovider': false,
    '__relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider': true,
    '__relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider': true,
    '__relay_internal__pv__timelineuserbioautotranslationrelayprovider': true,
  },
};

// placeholder 拉不到时的功能开关回退（X 原始 snake_case 名）。
const FALLBACK_FEATURES = {
  common: [
    'rweb_video_screen_enabled', 'rweb_cashtags_enabled',
    'profile_label_improvements_pcf_label_in_post_enabled', 'responsive_web_profile_redirect_enabled',
    'rweb_tipjar_consumption_enabled', 'verified_phone_label_enabled',
    'creator_subscriptions_tweet_preview_api_enabled', 'responsive_web_graphql_timeline_navigation_enabled',
    'responsive_web_graphql_skip_user_profile_image_extensions_enabled',
    'premium_content_api_read_enabled', 'communities_web_enable_tweet_community_results_fetch',
    'c9s_tweet_anatomy_moderator_badge_enabled', 'responsive_web_grok_analyze_button_fetch_trends_enabled',
    'responsive_web_grok_analyze_post_followups_enabled', 'rweb_cashtags_composer_attachment_enabled',
    'responsive_web_jetfuel_frame', 'rweb_sports_post_context_enabled',
    'responsive_web_grok_share_attachment_enabled', 'responsive_web_grok_annotations_enabled',
    'articles_preview_enabled', 'responsive_web_edit_tweet_api_enabled',
    'rweb_conversational_replies_downvote_enabled', 'graphql_is_translatable_rweb_tweet_is_translatable_enabled',
    'view_counts_everywhere_api_enabled', 'longform_notetweets_consumption_enabled',
    'responsive_web_twitter_article_tweet_consumption_enabled', 'content_disclosure_indicator_enabled',
    'content_disclosure_ai_generated_indicator_enabled', 'responsive_web_grok_show_grok_translated_post',
    'responsive_web_grok_analysis_button_from_backend', 'post_ctas_fetch_enabled',
    'freedom_of_speech_not_reach_fetch_enabled', 'standardized_nudges_misinfo',
    'tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled',
    'longform_notetweets_rich_text_read_enabled', 'longform_notetweets_inline_media_enabled',
    'responsive_web_nested_quote_preview_enabled', 'responsive_web_grok_image_annotation_enabled',
    'responsive_web_grok_imagine_annotation_enabled', 'responsive_web_made_on_x_label_enabled',
    'responsive_web_grok_community_note_auto_translation_is_enabled', 'responsive_web_enhance_cards_enabled',
    'responsive_web_graphql_exclude_directive_enabled', 'tweetypie_unmention_optimization_enabled',
    'tweet_awards_web_tipping_enabled', 'rweb_video_timestamps_enabled', 'responsive_web_media_download_video_enabled',
  ],
  createNoteExtra: [
    'longform_notetweets_creation_enabled', 'longform_notetweets_richtext_consumption_enabled',
    'articles_preview_enabled', 'tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled',
  ],
  userByScreenName: [
    'hidden_profile_subscriptions_enabled', 'profile_label_improvements_pcf_label_in_post_enabled',
    'responsive_web_profile_redirect_enabled', 'rweb_tipjar_consumption_enabled', 'verified_phone_label_enabled',
    'subscriptions_verification_info_is_identity_verified_enabled',
    'subscriptions_verification_info_verified_since_enabled', 'highlights_tweets_tab_ui_enabled',
    'responsive_web_twitter_article_notes_tab_enabled', 'subscriptions_feature_can_gift_premium',
    'creator_subscriptions_tweet_preview_api_enabled', 'responsive_web_graphql_timeline_navigation_enabled',
  ],
};

const FIELD_TOGGLES = [
  'withArticleRichContentState', 'withArticlePlainText', 'withArticleSummaryText',
  'withArticleVoiceOver', 'withGrokAnalyze', 'withDisallowedReplyControls',
  'withPayments', 'withAuxiliaryUserLabels',
];

let placeholderPromise = null;
async function loadPlaceholder() {
  if (!placeholderPromise) {
    placeholderPromise = (async () => {
      // 允许离线注入本地快照或替身：X_PLACEHOLDER_JSON=<path>
      const local = process.env.X_PLACEHOLDER_JSON;
      if (local) {
        try { return JSON.parse(readFileSync(local, 'utf8')); } catch { /* 继续远端 */ }
      }
      try {
        const r = await bootstrapFetch('https://raw.githubusercontent.com/fa0311/twitter-openapi/main/src/config/placeholder.json', { timeoutMs: 5000 });
        if (r.ok) return await r.json();
      } catch { /* 无网络/被拦：回退内置表 */ }
      return null;
    })();
  }
  return placeholderPromise;
}

export async function descriptorFor(operationName) {
  const ph = await loadPlaceholder();
  const entry = ph?.[operationName];
  const queryId = entry?.queryId || FALLBACK_QUERY_IDS[operationName];
  if (!queryId) throw new Error(`没有 ${operationName} 的 queryId`);

  let featureNames;
  if (entry?.features && Object.keys(entry.features).length) {
    // placeholder 里是完整 { name: bool }，原样使用。
    const features = { ...entry.features };
    const fieldToggles = entry?.fieldToggles ? { ...entry.fieldToggles } : {};
    return {
      queryId,
      operationName,
      method: (entry?.['@method'] || 'GET').toUpperCase(),
      features,
      fieldToggles,
    };
  }
  if (operationName === 'UserByScreenName') {
    featureNames = FALLBACK_FEATURES.userByScreenName;
  } else if (operationName === 'CreateNoteTweet') {
    featureNames = [...new Set([...FALLBACK_FEATURES.common, ...FALLBACK_FEATURES.createNoteExtra])];
  } else {
    featureNames = FALLBACK_FEATURES.common;
  }
  if (operationName === 'DeleteTweet') featureNames = [];
  const isQuery = ['UserByScreenName', 'UserByRestId', 'UserTweets', 'TweetDetail',
    'TweetResultByRestId', 'SearchTimeline'].includes(operationName);
  const features = Object.fromEntries(featureNames.map(name => [name, true]));
  const fieldToggles = isQuery
    ? Object.fromEntries(FIELD_TOGGLES.map(name => [name, false]))
    : {};
  return {
    queryId,
    operationName,
    method: isQuery ? 'GET' : 'POST',
    features,
    fieldToggles,
  };
}

export async function openSession({ requireLogin = true } = {}) {
  const tab = await cdp.Tab.open();
  try {
    await tab.go(HOME);
    await cdp.waitFor(tab, `document.readyState === 'complete'`, 30000, 'X 首页加载');
    const state = await tab.eval(`new Promise(resolve => {
      const t0 = Date.now();
      const findProfileLink = () => {
        const fixed = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
        if (fixed) return fixed;
        return [...document.querySelectorAll('a[href^="/"]')].find(a => {
          const label = (a.getAttribute('aria-label') || '').trim();
          return label === '个人资料' || label === 'Profile'
            || [...a.querySelectorAll('span')].some(s => ['个人资料', 'Profile'].includes((s.textContent || '').trim()));
        }) || null;
      };
      const iv = setInterval(() => {
        const link = findProfileLink();
        const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
        if (link || btn) {
          clearInterval(iv);
          resolve({ ok: true, href: link ? link.getAttribute('href') : null, btn: btn ? btn.innerText : '' });
          return;
        }
        if (Date.now() - t0 > 15000) {
          clearInterval(iv);
          resolve({ ok: false, url: location.href });
        }
      }, 250);
    })`, 20000);
    if (!state?.ok) {
      if (requireLogin) {
        throw new LoginError(`X 登录态失效（停在 ${state?.url || '?'}）：请先在专用 profile 里手工登录 x.com 再重试`);
      }
      tab.loginState = state;
    } else {
      tab.xState = state;
    }
    return tab;
  } catch (e) {
    await tab.close();
    throw e;
  }
}

export async function getProfileHandle(tab) {
  if (tab.xState) {
    if (tab.xState.href) {
      const h = tab.xState.href.split('/').filter(Boolean)[0];
      if (h) return h.replace(/^@/, '');
    }
    const m = String(tab.xState.btn || '').match(/@([A-Za-z0-9_]{1,15})/);
    if (m) return m[1];
  }
  const probe = await tab.eval(`(() => {
    const fixed = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    const link = fixed || [...document.querySelectorAll('a[href^="/"]')].find(a => {
      const label = (a.getAttribute('aria-label') || '').trim();
      return label === '个人资料' || label === 'Profile'
        || [...a.querySelectorAll('span')].some(s => ['个人资料', 'Profile'].includes((s.textContent || '').trim()));
    }) || null;
    const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    return { href: link ? link.getAttribute('href') : null, btn: btn ? btn.innerText : '' };
  })()`);
  if (probe?.href) return probe.href.split('/').filter(Boolean)[0].replace(/^@/, '');
  const m = String(probe?.btn || '').match(/@([A-Za-z0-9_]{1,15})/);
  if (m) return m[1];
  throw new LoginError('页面里找不到当前账号 handle：请确认已登录 x.com');
}

// 在页面上下文用登录态 fetch 调 GraphQL；写请求（POST）必须带 X-Client-Transaction-Id。
export async function graphql(tab, operationName, variables, { timeoutMs = 60000 } = {}) {
  const op = await descriptorFor(operationName);
  const path = `/i/api/graphql/${op.queryId}/${op.operationName}`;
  const url = new URL(`https://x.com${path}`);
  let body = null;
  if (op.method === 'GET') {
    url.searchParams.set('variables', JSON.stringify(variables));
    url.searchParams.set('features', JSON.stringify(op.features));
    if (op.fieldToggles && Object.keys(op.fieldToggles).length) {
      url.searchParams.set('fieldToggles', JSON.stringify(op.fieldToggles));
    }
  } else {
    const payload = { variables, features: op.features, queryId: op.queryId };
    if (op.fieldToggles && Object.keys(op.fieldToggles).length) payload.fieldToggles = op.fieldToggles;
    body = JSON.stringify(payload);
  }
  const headers = {
    authorization: `Bearer ${PUBLIC_BEARER}`,
    'x-twitter-active-user': 'yes',
    'x-twitter-auth-type': 'OAuth2Session',
  };
  if (op.method === 'POST') {
    headers['content-type'] = 'application/json';
    try {
      headers['x-client-transaction-id'] = await transactionId('POST', path);
    } catch (e) {
      throw new Error(`X ${operationName} 写请求未发送：Transaction ID 生成失败（${e.message}）`);
    }
  }
  const ret = await tab.eval(`(async () => {
    const ct0m = document.cookie.match(/(?:^|; )ct0=([^;]+)/);
    const headers = ${JSON.stringify(headers)};
    if (ct0m) headers['x-csrf-token'] = decodeURIComponent(ct0m[1]);
    try {
      const res = await fetch(${JSON.stringify(url.toString())}, {
        method: ${JSON.stringify(op.method)},
        credentials: 'include',
        headers,
        ${body ? `body: ${JSON.stringify(body)},` : ''}
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return { __status: res.status, __ok: res.ok, __text: json ? null : text.slice(0, 500), json };
    } catch (e) {
      return { __xError: String(e && e.message || e) };
    }
  })()`, timeoutMs);
  if (ret?.__xError) throw new Error(`X ${operationName} 调用失败：${ret.__xError}`);
  if (!ret?.__ok) {
    const detail = ret?.json?.errors?.map(e => e.message || JSON.stringify(e)).join('；') || ret?.__text || '无响应内容';
    throw new Error(`X ${operationName} HTTP ${ret?.__status}：${detail}`);
  }
  if (ret?.json?.errors?.length) {
    const msg = ret.json.errors.map(e => e.message || JSON.stringify(e)).join('；');
    throw new Error(`X ${operationName} 返回错误：${msg}`);
  }
  const data = ret?.json?.data ?? ret?.json ?? {};
  if (data && typeof data === 'object') {
    for (const [key, val] of Object.entries(data)) {
      if (val && typeof val === 'object' && Array.isArray(val.errors) && val.errors.length) {
        const msg = val.errors.map(e => e.message || JSON.stringify(e)).join('；');
        throw new Error(`X ${operationName}.${key} 返回错误：${msg}`);
      }
    }
  }
  return data;
}

// ── 响应归一化（纯函数，可离线单测） ──────────────────────────────────

export function parseUserResult(result) {
  if (!result || typeof result !== 'object') return null;
  if (result.__typename === 'UserUnavailable' || result.reason) return null;
  const legacy = result.legacy || {};
  const core = result.core || {};
  const screenName = core.screen_name || legacy.screen_name || null;
  const id = result.rest_id || legacy.id_str || null;
  if (!id && !screenName) return null;
  const num = v => (v === undefined || v === null || !Number.isFinite(Number(v))) ? null : Number(v);
  const urlEntry = legacy.entities?.url?.urls?.[0];
  const bio = result.profile_bio?.description ?? legacy.description ?? null;
  const location = (typeof result.location === 'string' ? result.location : result.location?.location) ?? legacy.location ?? null;
  const website = (typeof result.website === 'string' ? result.website : result.website?.url) || urlEntry?.expanded_url || urlEntry?.url || null;
  return {
    id,
    screen_name: screenName,
    name: core.name || legacy.name || null,
    description: bio,
    location,
    url: website,
    followers_count: num(result.relationship_counts?.followers ?? legacy.followers_count),
    following_count: num(result.relationship_counts?.following ?? legacy.friends_count),
    tweet_count: num(result.tweet_counts?.tweets ?? legacy.statuses_count),
    listed_count: num(legacy.listed_count),
    likes_count: num(result.action_counts?.favorites_count ?? legacy.favourites_count),
    media_count: num(result.tweet_counts?.media_tweets ?? legacy.media_count),
    is_blue_verified: result.is_blue_verified ?? legacy.is_blue_verified ?? null,
    verified: result.verification?.verified ?? legacy.verified ?? null,
    verified_type: result.verification?.verified_type || null,
    avatar: result.avatar?.image_url || legacy.profile_image_url_https || null,
    banner: result.banner?.image_url || legacy.profile_banner_url || null,
    created_at: core.created_at || legacy.created_at || null,
    protected: result.privacy?.protected ?? legacy.protected ?? null,
  };
}

function parseTweetUser(t) {
  const u = t?.core?.user_results?.result;
  if (!u) return null;
  const legacy = u.legacy || {};
  const core = u.core || {};
  const id = u.rest_id || legacy.id_str || null;
  const screenName = core.screen_name || legacy.screen_name || null;
  if (!id && !screenName) return null;
  return {
    id,
    screen_name: screenName,
    name: core.name || legacy.name || null,
    avatar: u.avatar?.image_url || legacy.profile_image_url_https || null,
    is_blue_verified: u.is_blue_verified ?? legacy.is_blue_verified ?? null,
  };
}

function unwrapTweetResult(result) {
  let t = result;
  let guard = 0;
  while (t && t.__typename === 'TweetWithVisibilityResults' && t.tweet && guard++ < 3) t = t.tweet;
  if (t && t.tweet && !t.legacy && !t.rest_id && guard < 3) t = t.tweet;
  return t;
}

export function parseTweetResult(result, { depth = 0 } = {}) {
  if (!result || typeof result !== 'object') return null;
  const t = unwrapTweetResult(result);
  if (!t || (!t.legacy && !t.details && !t.rest_id)) {
    if (t?.__typename === 'TweetTombstone' || t?.__typename === 'TweetUnavailable') return null;
    return null;
  }
  const legacy = t.legacy || {};
  const details = t.details || {};
  const counts = t.counts || {};
  const id = t.rest_id || legacy.id_str || null;
  if (!id) return null;
  const note = t.note_tweet?.note_tweet_results?.result;
  const text = note?.text || details.full_text || legacy.full_text || '';
  const author = parseTweetUser(t);
  const mediaRaw = legacy.extended_entities?.media || legacy.entities?.media || [];
  const media = mediaRaw.map(m => ({
    type: m.type || null,
    url: m.media_url_https || m.media_url || null,
    video_url: m.video_info?.variants?.filter(v => v.content_type === 'video/mp4')
      ?.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))?.[0]?.url || null,
    alt_text: m.ext_alt_text || null,
    width: m.original_info?.width ?? null,
    height: m.original_info?.height ?? null,
  }));
  const viewCountRaw = t.views?.count ?? legacy.views?.count;
  const views = viewCountRaw === undefined || viewCountRaw === null || Number.isNaN(Number(viewCountRaw))
    ? null : Number(viewCountRaw);
  const handle = author?.screen_name;
  let quoted = null;
  if (depth === 0 && t.quoted_status_result?.result) {
    quoted = parseTweetResult(t.quoted_status_result.result, { depth: 1 });
    if (quoted) {
      quoted = {
        id: quoted.id,
        author: quoted.author?.screen_name ? `@${quoted.author.screen_name}` : null,
        text: quoted.text,
        url: quoted.url,
      };
    }
  }
  return {
    id,
    url: handle ? `https://x.com/${handle}/status/${id}` : `https://x.com/i/status/${id}`,
    author,
    text,
    created_at: legacy.created_at || (details.created_at_ms ? new Date(details.created_at_ms).toUTCString() : null),
    lang: legacy.lang || null,
    is_note_tweet: !!note,
    reply_to_id: legacy.in_reply_to_status_id_str || legacy.in_reply_to_status_id || null,
    reply_to_screen_name: legacy.in_reply_to_screen_name || null,
    is_quote: !!(legacy.is_quote_status || quoted),
    quoted,
    metrics: {
      views,
      likes: numOrNull(counts.favorite_count ?? legacy.favorite_count),
      retweets: numOrNull(counts.retweet_count ?? legacy.retweet_count),
      replies: numOrNull(counts.reply_count ?? legacy.reply_count),
      quotes: numOrNull(counts.quote_count ?? legacy.quote_count),
      bookmarks: numOrNull(counts.bookmark_count ?? legacy.bookmark_count),
    },
    media,
    media_count: media.length,
  };
}

function numOrNull(v) {
  if (v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// 从 timeline instructions 里抽推文与底部游标。纯函数。
export function extractInstructions(instructions) {
  const raw = [];
  let cursor = null;
  if (!Array.isArray(instructions)) return { tweets: [], cursor: null };
  for (const inst of instructions) {
    if (!inst) continue;
    for (const entry of inst.entries || []) {
      const content = entry?.content || {};
      if (content.cursorType === 'Bottom' && content.value) cursor = content.value;
      if (content.entryType === 'TimelineTimelineItem') {
        const r = content.itemContent?.tweet_results?.result;
        if (r) raw.push(r);
      } else if (content.entryType === 'TimelineTimelineModule') {
        for (const item of content.items || []) {
          const r = item?.item?.itemContent?.tweet_results?.result;
          if (r) raw.push(r);
        }
      } else if (content.itemContent?.tweet_results?.result) {
        raw.push(content.itemContent.tweet_results.result);
      }
    }
    if (inst.cursorType === 'Bottom' && inst.value) cursor = inst.value;
  }
  const seen = new Set();
  const tweets = [];
  for (const r of raw) {
    const tw = parseTweetResult(r);
    if (!tw || !tw.id || seen.has(tw.id)) continue;
    if (tw.metrics && r?.legacy?.promoted) continue;
    seen.add(tw.id);
    tweets.push(tw);
  }
  return { tweets, cursor };
}

// ── 读取接口 ──────────────────────────────────────────────────────────

export async function getUserByScreenName(tab, screenName) {
  const data = await graphql(tab, 'UserByScreenName', { screen_name: String(screenName).replace(/^@/, ''), withGrokTranslatedBio: false });
  return parseUserResult(data?.user?.result);
}

export async function getUserByRestId(tab, userId) {
  const data = await graphql(tab, 'UserByRestId', { userId: String(userId), withSafetyModeUserFields: true });
  return parseUserResult(data?.user?.result) || parseUserResult(data?.user);
}

export async function getOwnProfile(tab) {
  const handle = await getProfileHandle(tab);
  const user = await getUserByScreenName(tab, handle);
  if (!user) throw new Error(`取账号资料失败：@${handle}`);
  return user;
}

function timelineInstructionsFor(operation, data) {
  if (operation === 'UserTweets') {
    return data?.user?.result?.timeline?.timeline?.instructions
      || data?.user?.result?.timeline_v2?.timeline?.instructions
      || null;
  }
  if (operation === 'SearchTimeline') {
    return data?.search_by_raw_query?.search_timeline?.timeline?.instructions || null;
  }
  return null;
}

async function fetchTimeline(tab, operation, makeVariables, instructionsOf, limit, { maxPages = 5 } = {}) {
  const want = Math.max(1, Math.min(Number(limit) || 20, 100));
  const seen = new Set();
  const out = [];
  let cursor = null;
  let lastCursor = null;
  for (let page = 0; page < maxPages && out.length < want; page++) {
    const variables = makeVariables({ limit: want, have: out.length, cursor });
    const data = await graphql(tab, operation, variables);
    const { tweets, cursor: next } = extractInstructions(instructionsOf(data));
    for (const tw of tweets) {
      if (seen.has(tw.id)) continue;
      seen.add(tw.id);
      out.push(tw);
      if (out.length >= want) break;
    }
    if (!next || next === cursor || next === lastCursor) break;
    lastCursor = cursor;
    cursor = next;
    if (out.length < want) await cdp.sleep(400 + Math.floor(Math.random() * 400));
  }
  return out.slice(0, want);
}

export async function getUserTweets(tab, userId, limit = 20) {
  return fetchTimeline(
    tab,
    'UserTweets',
    ({ limit: want, have, cursor }) => ({
      count: Math.min(want - have + 5, 40),
      includePromotedContent: false,
      latestControlAvailable: true,
      requestContext: 'launch',
      userId: String(userId),
      withQuickPromoteEligibilityTweetFields: true,
      withVoice: true,
      withV2Timeline: true,
      ...(cursor ? { cursor } : {}),
    }),
    data => timelineInstructionsFor('UserTweets', data),
    limit,
    { maxPages: Math.min(6, Math.max(2, Math.ceil((Number(limit) || 20) / 20) + 2)) },
  );
}

export async function searchTweets(tab, rawQuery, { product = 'Top', limit = 20 } = {}) {
  const allowed = ['Top', 'Latest', 'Photos', 'Videos'];
  if (!allowed.includes(product)) throw new Error(`product 只能是 ${allowed.join('|')}`);
  const q = String(rawQuery || '').trim();
  if (!q) throw new Error('搜索词不能为空');
  const want = Math.max(1, Math.min(Number(limit) || 20, 100));
  const maxPages = Math.min(6, Math.max(2, Math.ceil(want / 20) + 2));
  const seen = new Set();
  const out = [];
  let cursor = null;
  let lastCursor = null;
  for (let page = 0; page < maxPages && out.length < want; page++) {
    const variables = {
      rawQuery: q,
      product,
      querySource: 'typed_query',
      count: Math.min(want - out.length + 5, 40),
      withMediaGridTweet: false,
      ...SEARCH_BY_RAW_QUERY.relayVars,
      ...(cursor ? { cursor } : {}),
    };
    const url = `https://api.x.com/graphql/${SEARCH_BY_RAW_QUERY.queryId}/SearchByRawQuery?variables=${encodeURIComponent(JSON.stringify(variables))}`;
    const ret = await pageGraphqlFetch(tab, url, 'GET', null, 'SearchByRawQuery');
    const data = ret?.data ?? ret ?? {};
    const { tweets, cursor: next } = extractInstructions(timelineInstructionsFor('SearchTimeline', data));
    for (const tw of tweets) {
      if (seen.has(tw.id)) continue;
      seen.add(tw.id);
      out.push(tw);
      if (out.length >= want) break;
    }
    if (!next || next === cursor || next === lastCursor) break;
    lastCursor = cursor;
    cursor = next;
    if (out.length < want) await cdp.sleep(400 + Math.floor(Math.random() * 400));
  }
  return out.slice(0, want);
}

// 通用带登录态页面 fetch：返回解析后的 JSON；错误信息带 HTTP 状态和响应摘要。
async function pageGraphqlFetch(tab, url, method = 'GET', body = null, label = 'GraphQL', { timeoutMs = 60000, headers: extraHeaders = {} } = {}) {
  const headers = {
    authorization: `Bearer ${PUBLIC_BEARER}`,
    'x-twitter-active-user': 'yes',
    'x-twitter-auth-type': 'OAuth2Session',
    ...extraHeaders,
  };
  if (method === 'POST') headers['content-type'] = 'application/json';
  const ret = await tab.eval(`(async () => {
    const ct0m = document.cookie.match(/(?:^|; )ct0=([^;]+)/);
    const headers = ${JSON.stringify(headers)};
    if (ct0m) headers['x-csrf-token'] = decodeURIComponent(ct0m[1]);
    try {
      const res = await fetch(${JSON.stringify(url)}, {
        method: ${JSON.stringify(method)},
        credentials: 'include',
        headers,
        ${body ? `body: ${JSON.stringify(body)},` : ''}
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return { __status: res.status, __ok: res.ok, __text: json ? null : text.slice(0, 500), json };
    } catch (e) {
      return { __xError: String(e && e.message || e) };
    }
  })()`, timeoutMs);
  if (ret?.__xError) throw new Error(`X ${label} 调用失败：${ret.__xError}`);
  if (!ret?.__ok) {
    const detail = ret?.json?.errors?.map(e => e.message || JSON.stringify(e)).join('；') || ret?.__text || '无响应内容';
    throw new Error(`X ${label} HTTP ${ret?.__status}：${detail}`);
  }
  if (ret?.json?.errors?.length) {
    const msg = ret.json.errors.map(e => e.message || JSON.stringify(e)).join('；');
    throw new Error(`X ${label} 返回错误：${msg}`);
  }
  const data = ret?.json?.data ?? ret?.json ?? {};
  if (data && typeof data === 'object') {
    for (const [key, val] of Object.entries(data)) {
      if (val && typeof val === 'object' && Array.isArray(val.errors) && val.errors.length) {
        const msg = val.errors.map(e => e.message || JSON.stringify(e)).join('；');
        throw new Error(`X ${label}.${key} 返回错误：${msg}`);
      }
    }
  }
  return ret?.json?.data ?? ret?.json ?? {};
}

export async function getTweetById(tab, tweetId, { retries = 1, delayMs = 1500 } = {}) {
  let lastErr;
  for (let i = 1; i <= retries; i++) {
    try {
      const data = await graphql(tab, 'TweetResultByRestId', {
        tweetId: String(tweetId),
        withCommunity: false,
        includePromotedContent: false,
        withVoice: false,
        withBirdwatchNotes: false,
      });
      const tw = parseTweetResult(data?.tweetResult?.result);
      if (tw) return tw;
      lastErr = new Error('推文不存在或不可见');
    } catch (e) {
      lastErr = e;
    }
    if (i < retries) await cdp.sleep(delayMs);
  }
  if (lastErr) throw lastErr;
  return null;
}

export async function getTweetDetail(tab, tweetId) {
  const id = String(tweetId);
  let detailTweets = [];
  let cursor = null;
  try {
    const data = await graphql(tab, 'TweetDetail', {
      focalTweetId: id,
      referrer: 'tweet',
      with_rux_injections: false,
      includePromotedContent: false,
      rankingMode: 'Relevance',
      withCommunity: true,
      withQuickPromoteEligibilityTweetFields: true,
      withBirdwatchNotes: true,
      withVoice: true,
    });
    const instructions = data?.threaded_conversation_with_injections_v2?.instructions
      || data?.tweetResult?.result?.timeline?.instructions || [];
    const parsed = extractInstructions(instructions);
    detailTweets = parsed.tweets;
    cursor = parsed.cursor;
  } catch (e) {
    if (cdp.DEBUG) adapterOutput.error(`[x] TweetDetail 失败，回退单条接口：${e.message}`);
  }
  const focal = detailTweets.find(t => t.id === id) || await getTweetById(tab, id);
  const replies = detailTweets.filter(t => t.id !== id);
  return { focal, replies, cursor };
}

// ── 媒体上传（页面上下文 fetch，带登录态） ──────────────────────────────

export async function uploadMedia(tab, { path, ext, mime, size }) {
  const b64 = readFileSync(path).toString('base64');
  const category = ext === 'gif' ? 'tweet_gif' : 'tweet_image';
  const filename = path.split(/[\\/]/).pop() || 'image';
  const ret = await tab.eval(`(async () => {
    const BASE1 = 'https://upload.x.com/i/media/upload.json';
    const BASE2 = 'https://upload.twitter.com/i/media/upload.json';
    const b64 = ${JSON.stringify(b64)};
    const mime = ${JSON.stringify(mime)};
    const filename = ${JSON.stringify(filename)};
    const category = ${JSON.stringify(category)};
    const total = ${Number(size)};
    const ct0m = document.cookie.match(/(?:^|; )ct0=([^;]+)/);
    const ct0 = ct0m ? decodeURIComponent(ct0m[1]) : '';
    const headers = {
      authorization: 'Bearer ${PUBLIC_BEARER}',
      'x-csrf-token': ct0,
      'x-twitter-active-user': 'yes',
      'x-twitter-auth-type': 'OAuth2Session',
    };
    async function run(base) {
      const initForm = new FormData();
      initForm.append('command', 'INIT');
      initForm.append('total_bytes', String(total));
      initForm.append('media_type', mime);
      initForm.append('media_category', category);
      let r = await fetch(base, { method: 'POST', credentials: 'include', headers, body: initForm });
      let txt = await r.text();
      if (!r.ok) throw new Error('INIT HTTP ' + r.status + ' ' + txt.slice(0, 200));
      let j = JSON.parse(txt);
      const mediaId = j.media_id_string || (j.media_id ? String(j.media_id) : '');
      if (!mediaId) throw new Error('INIT 没返回 media_id');
      const appForm = new FormData();
      appForm.append('command', 'APPEND');
      appForm.append('media_id', mediaId);
      appForm.append('segment_index', '0');
      appForm.append('media_data', b64);
      r = await fetch(base, { method: 'POST', credentials: 'include', headers, body: appForm });
      txt = await r.text();
      if (!r.ok) throw new Error('APPEND HTTP ' + r.status + ' ' + txt.slice(0, 200));
      const finForm = new FormData();
      finForm.append('command', 'FINALIZE');
      finForm.append('media_id', mediaId);
      r = await fetch(base, { method: 'POST', credentials: 'include', headers, body: finForm });
      txt = await r.text();
      if (!r.ok) throw new Error('FINALIZE HTTP ' + r.status + ' ' + txt.slice(0, 200));
      j = JSON.parse(txt);
      let info = j.processing_info;
      for (let i = 0; info && info.state && info.state !== 'succeeded' && i < 20; i++) {
        if (info.state === 'failed') throw new Error('媒体处理失败：' + JSON.stringify(info.error || info));
        await new Promise(res => setTimeout(res, 1000));
        const sr = await fetch(base + '?command=STATUS&media_id=' + encodeURIComponent(mediaId), {
          credentials: 'include', headers,
        });
        const stxt = await sr.text();
        if (!sr.ok) throw new Error('STATUS HTTP ' + sr.status + ' ' + stxt.slice(0, 200));
        info = JSON.parse(stxt).processing_info;
      }
      if (info && info.state && info.state !== 'succeeded') throw new Error('媒体处理超时：' + info.state);
      return mediaId;
    }
    try {
      const media_id = await run(BASE1);
      return { ok: true, media_id };
    } catch (e1) {
      try {
        const media_id = await run(BASE2);
        return { ok: true, media_id };
      } catch (e2) {
        return { ok: false, error: String(e1 && e1.message || e1) + ' / ' + String(e2 && e2.message || e2) };
      }
    }
  })()`, 120000);
  if (!ret?.ok) throw new Error(`媒体上传失败：${ret?.error || '未知错误'}`);
  return ret.media_id;
}

// ── 写接口 ────────────────────────────────────────────────────────────

function extractCreatedTweetId(data) {
  return data?.create_tweet?.tweet_results?.result?.rest_id
    || data?.notetweet_create?.tweet_results?.result?.rest_id
    || data?.create_note_tweet?.tweet_results?.result?.rest_id
    || data?.create_tweet?.tweet_results?.result?.tweet?.rest_id
    || null;
}

export async function createTweet(tab, { text, replyTo = null, quoteId = null, mediaIds = [] }) {
  const route = tweetCreateRoute(text);
  const variables = {
    tweet_text: text,
    media: {
      media_entities: mediaIds.map(id => ({ media_id: String(id), tagged_users: [] })),
      possibly_sensitive: false,
    },
    semantic_annotation_ids: [],
    dark_request: false,
    includePromotedContent: false,
  };
  if (replyTo) {
    variables.reply = { in_reply_to_tweet_id: String(replyTo), exclude_reply_user_ids: [] };
  }
  if (quoteId) {
    variables.attachment_url = `https://x.com/i/status/${quoteId}`;
  }
  if (route.operation === 'CreateNoteTweet') {
    variables.disallowed_reply_options = null;
  }
  const data = await graphql(tab, route.operation, variables);
  const id = extractCreatedTweetId(data);
  if (!id) throw new Error(`创建推文未返回 ID（operation=${route.operation}）`);
  return { id: String(id), operation: route.operation, weighted: route.weighted };
}

export async function deleteTweet(tab, tweetId) {
  const data = await graphql(tab, 'DeleteTweet', { tweet_id: String(tweetId), dark_request: false });
  return data;
}

// 回读等待：直到拿到推文且正文匹配，或超时。返回 {status:'verified'|'mismatch'|'pending', tweet, reason}
export async function verifyCreatedTweet(tab, tweetId, { text, mediaCount = 0, replyTo = null, quoteId = null }, { tries = 6, delayMs = 2500 } = {}) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const tw = await getTweetById(tab, tweetId, { retries: 1 });
      last = tw;
      if (tw) {
        // 带图推文的回读正文末尾会多出媒体 t.co 链接，比对时去掉。
        const stripMediaLink = s => String(s || '').replace(/\s*https?:\/\/t\.co\/[A-Za-z0-9]+\s*$/, '');
        const textOk = squash(stripMediaLink(tw.text)) === squash(stripMediaLink(text));
        const mediaOk = mediaCount === 0 || tw.media_count >= mediaCount;
        const replyOk = !replyTo || String(tw.reply_to_id || '') === String(replyTo);
        const quoteOk = !quoteId || !!tw.quoted || String(tw.quoted?.id || '') === String(quoteId);
        if (textOk && mediaOk && replyOk && quoteOk) return { status: 'verified', tweet: tw };
        return {
          status: 'mismatch',
          tweet: tw,
          reason: [
            !textOk ? `正文不一致（回读 ${tw.text.length} 字 vs 提交 ${String(text).length} 字）` : null,
            !mediaOk ? `图片数不一致（回读 ${tw.media_count} vs 提交 ${mediaCount}）` : null,
            !replyOk ? `回复目标不一致（回读 ${tw.reply_to_id || 'null'}）` : null,
            !quoteOk ? '回读未发现引用卡片' : null,
          ].filter(Boolean).join('；'),
        };
      }
    } catch (e) {
      last = null;
      if (cdp.DEBUG) adapterOutput.error(`[x] 回读 ${tweetId} 第 ${i + 1} 次：${e.message}`);
    }
    if (i < tries - 1) await cdp.sleep(delayMs);
  }
  return { status: 'pending', tweet: last };
}