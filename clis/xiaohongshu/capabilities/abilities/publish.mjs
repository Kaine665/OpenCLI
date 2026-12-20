import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 发布图文笔记。默认 dry-run，只有 --exec 才真的发。
// 流程与选择器移植自 Easel 的 xhs_publish.py（其源头是 xpzouying/xiaohongshu-mcp），
// 关键在于三件事：正文必须逐字输入、话题必须点联想项、发布按钮是闭合 Shadow DOM 要按坐标点。
import { readFileSync, existsSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { calcTitleLength, normalizeContent, findLeak } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';
import { compactContent, readNoteContent } from '../lib/note-state.mjs';

const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish?source=official';
const MANAGER = 'https://creator.xiaohongshu.com/new/note-manager';
const NOTE_API = /\/note\/user\/posted/;

const MAX_IMAGES = 9;
const MAX_BYTES = 32 * 1024 * 1024;   // 平台标注：单张最大 32MB

// ── 稿子解析 ──────────────────────────────────────────────────────────
function loadDraft(file) {
  const raw = readFileSync(file, 'utf8');
  const lines = raw.split(/\r?\n/);
  const titleLine = lines.find(l => l.trim().startsWith('#'));
  if (!titleLine) throw new Error('稿子缺少标题行（需以 # 开头）');
  const title = titleLine.replace(/^#+\s*/, '').trim();
  let rest = lines.slice(lines.indexOf(titleLine) + 1);
  const lastIdx = [...rest].reverse().findIndex(l => /^\s*#\S/.test(l));
  let tags = [];
  if (lastIdx !== -1) {
    const i = rest.length - 1 - lastIdx;
    tags = rest[i].split(/\s+/).filter(t => t.startsWith('#')).map(t => t.replace(/^#/, ''));
    rest = rest.slice(0, i);
  }
  const body = normalizeContent(rest.join('\n').trim());
  return { title, body, tags };
}

function checkImages(list) {
  const out = [];
  for (const p of list) {
    if (!existsSync(p)) throw new Error(`图片不存在：${p}`);
    if (!/\.(jpg|jpeg|png|webp)$/i.test(p)) throw new Error(`图片格式不支持：${basename(p)}`);
    const size = statSync(p).size;
    if (size > MAX_BYTES) throw new Error(`图片超过 20MB：${basename(p)} ${(size / 1048576).toFixed(1)}MB`);
    out.push(p);
  }
  if (!out.length) throw new Error('至少需要 1 张图片（图文贴）');
  if (out.length > MAX_IMAGES) throw new Error(`最多 ${MAX_IMAGES} 张图片`);
  return out;
}

// ── 浏览器动作（能力私有，不进共享层）────────────────────────────────
const q = (sel, idx = 0) => `(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.offsetParent!==null||e.getClientRects().length); const el=els[${idx}]; if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2, w:r.width, h:r.height, text:(el.innerText||'').trim().slice(0,40)}; })()`;

async function clickAt(tab, x, y) {
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.sleep(60);
  await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 });
  await cdp.sleep(50);
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0 });
}

async function clickSel(tab, sel, { idx = 0, js = false, what = sel } = {}) {
  const box = await tab.eval(q(sel, idx));
  if (!box) throw new Error(`找不到元素：${what}`);
  if (js) await tab.eval(`document.querySelectorAll(${JSON.stringify(sel)})[${idx}].click()`);
  else await clickAt(tab, box.x, box.y);
  return box;
}

// 逐字输入。中文走 Input.insertText（等价于输入法上屏），不能靠 keyCode 拼。
async function typeText(tab, text, { delay = [40, 120] } = {}) {
  for (const ch of text) {
    await tab.send('Input.insertText', { text: ch });
    await cdp.sleep(delay[0] + Math.random() * (delay[1] - delay[0]));
  }
}

async function pressKey(tab, key, code, vk, modifiers = 0) {
  await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
  await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
}

const waitFor = cdp.waitFor;   // 共享层已有一版，不再各写一份

async function uploadOne(tab, selector, file) {
  await tab.send('DOM.enable');
  const { root } = await tab.send('DOM.getDocument', { depth: 1 });
  const { nodeId } = await tab.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`找不到文件输入框：${selector}`);
  await tab.send('DOM.setFileInputFiles', { files: [file], nodeId });
}

// 切到「上传图文」tab。页面里 .creator-tab 有多份重复节点（部分在屏幕外），
// 所以不按索引取，直接在页面内挑"可见且文字匹配"的那个点。
async function switchToImageTab(tab) {
  await waitFor(tab, `!!document.querySelector('div.upload-content')`, 20000, '发布页加载');
  const r = await tab.eval(`(() => {
    const tabs = [...document.querySelectorAll('.creator-tab')].filter(e => {
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.x > 0 && b.y > 0 && (e.innerText || '').trim() === '上传图文';
    });
    if (!tabs.length) return {ok:false, all:[...document.querySelectorAll('.creator-tab')].map(e=>(e.innerText||'').trim())};
    tabs[0].click();
    return {ok:true};
  })()`);
  if (!r.ok) throw new Error('找不到「上传图文」tab：' + JSON.stringify(r.all));
  // 图文模式的判据：文件框 accept 变成图片类型
  await waitFor(tab, `(() => { const i=document.querySelector('input[type=file]'); return !!i && /jpe?g|png|webp/i.test(i.getAttribute('accept')||''); })()`, 15000, '切换到上传图文');
}

async function uploadImages(tab, files) {
  for (let i = 0; i < files.length; i++) {
    const sel = i === 0 ? '.upload-input' : 'input[type=file]';
    const ok = await tab.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
    await uploadOne(tab, ok ? sel : 'input[type=file]', files[i]);
    adapterOutput.log(`  上传 ${i + 1}/${files.length}：${basename(files[i])}`);
    await waitFor(tab, `document.querySelectorAll('.img-preview-area .pr').length >= ${i + 1}`, 60000, `第 ${i + 1} 张图片预览`);
    await cdp.sleep(800);
  }
}

async function fillTitle(tab, title) {
  const sel = "div.d-input input, input[placeholder*='标题']";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const focused = await tab.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.focus(); el.click(); return document.activeElement === el; })()`);
    if (!focused) { await cdp.sleep(600); continue; }
    await cdp.sleep(200);
    await typeText(tab, title);
    await cdp.sleep(300);
    const val = await tab.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); return el ? el.value : ''; })()`);
    if (val.trim() === title.trim()) return;
    adapterOutput.log(`  标题未写入（当前「${val.slice(0, 20)}」），清空重试 ${attempt}/3`);
    await tab.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(el){ el.focus(); el.select && el.select(); } return 1; })()`);
    await pressKey(tab, 'Backspace', 'Backspace', 8);
    await cdp.sleep(300);
  }
  throw new Error('标题写入失败：输入框的值与实际标题不一致');
}

async function fillBody(tab, body) {
  const box = await tab.eval(q("div.ql-editor")) || await tab.eval(q("[contenteditable='true']"));
  if (!box) throw new Error('找不到正文输入框');
  await clickAt(tab, box.x, box.y);
  await cdp.sleep(300);
  await typeText(tab, body, { delay: [25, 90] });
  await cdp.sleep(400);
  const got = await tab.eval(`(() => { const el=document.querySelector("div.ql-editor") || document.querySelector("[contenteditable='true']"); return (el?.innerText || '').replace(/\\s+/g, ''); })()`);
  const want = body.replace(/\s+/g, '');
  if (compactContent(got) !== compactContent(want)) {
    throw new Error(`正文写入不完整：期望 ${want.length} 字，实际 ${got.length} 字`);
  }
}

// 话题：光标到末尾 → 空格 + # + 逐字 → 点联想第一项。中途不能点正文，否则 # 与话题名被拆开
// 联想列表是异步出的，固定等 900ms 会漏掉慢的那次（表现为话题退化成纯文本）；
// 这里改成轮询等最多 3 秒，仍未出现才放弃。
async function waitTopicItem(tab, timeoutMs = 3000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const item = await tab.eval(q('#creator-editor-topic-container .item'));
    if (item) return item;
    await cdp.sleep(150);
  }
  return null;
}

async function fillTags(tab, tags) {
  if (!tags.length) return [];
  const box = await tab.eval(q("[contenteditable='true'], div.ql-editor"));
  if (!box) throw new Error('找不到正文输入框，无法追加话题');
  await clickAt(tab, box.x, box.y);
  await pressKey(tab, 'End', 'End', 35, 2); // Ctrl+End
  await cdp.sleep(400);
  const unbound = [];
  for (const tag of tags) {
    await tab.send('Input.insertText', { text: ' ' });
    await cdp.sleep(150);
    await tab.send('Input.insertText', { text: '#' });
    await cdp.sleep(300);
    for (const ch of tag) {
      await tab.send('Input.insertText', { text: ch });
      await cdp.sleep(40 + Math.random() * 90);
    }
    const item = await waitTopicItem(tab);
    if (item) {
      await clickAt(tab, item.x, item.y);
      adapterOutput.log(`  话题已绑定：${tag}`);
    } else {
      await tab.send('Input.insertText', { text: ' ' });
      unbound.push(tag);
      adapterOutput.log(`  话题未联想，保留纯文本：${tag}`);
    }
    await cdp.sleep(400);
  }
  return unbound;
}

async function checkOverflow(tab) {
  for (const [sel, label] of [["div.title-container div.max_suffix", '标题'], ["div.edit-container div.length-error", '正文']]) {
    const t = await tab.eval(`(() => { const e=document.querySelector(${JSON.stringify(sel)}); return e && e.getClientRects().length ? (e.innerText||'').trim() : ''; })()`);
    if (t) throw new Error(`${label}超出平台限制：${t}`);
  }
}

async function clickPublish(tab) {
  const end = Date.now() + 20000;
  let box = null;
  while (Date.now() < end) {
    box = await tab.eval(`(() => {
      const el = document.querySelector('xhs-publish-btn');
      if (!el || !el.getClientRects().length) return null;
      if (el.getAttribute('is-publish') === 'false') return null;
      if (el.getAttribute('submit-disabled') === 'true') return null;
      const r = el.getBoundingClientRect();
      return {x: r.x, y: r.y, w: r.width, h: r.height, draftDisabled: el.getAttribute('is-save-draft')};
    })()`);
    if (box) break;
    await cdp.sleep(700);
  }
  if (!box) throw new Error('发布按钮一直不可点');

  // 宿主是闭合 Shadow DOM：双按钮时「发布」在右侧约 62%，单按钮时在中心；只尝试一次。
  const fractions = box.draftDisabled === 'false' ? [0.62] : [0.5];
  for (const f of fractions) {
    await clickAt(tab, box.x + box.w * f, box.y + box.h / 2);
    await cdp.sleep(1500);
    const changed = await tab.eval(`(() => {
      if (!location.href.includes('/publish/publish')) return 'left';
      const dlg = [...document.querySelectorAll('[class*=modal],[class*=dialog],[role=dialog]')].some(e => e.getClientRects().length);
      const toast = [...document.querySelectorAll('.d-message,.d-toast,[class*=toast],[class*=message]')].some(e => e.getClientRects().length);
      return dlg ? 'dialog' : (toast ? 'toast' : '');
    })()`);
    if (changed) return f;
  }
  throw new Error('发布按钮已尝试一次，未确认响应；先核对平台状态。');
}

async function confirmDialog(tab) {
  const end = Date.now() + 5000;
  const words = ['确认发布', '确定发布', '继续发布', '立即发布', '确认', '确定'];
  while (Date.now() < end) {
    const hit = await tab.eval(`(() => {
      const ws = ${JSON.stringify(words)};
      for (const b of document.querySelectorAll('button, .d-button, [role=button]')) {
        if (!b.getClientRects().length) continue;
        const t = (b.innerText || '').trim();
        if (!ws.includes(t)) continue;
        const r = b.getBoundingClientRect();
        return {x: r.x + r.width/2, y: r.y + r.height/2, text: t};
      }
      return null;
    })()`);
    if (hit) {
      adapterOutput.log(`  二次确认：${hit.text}`);
      await clickAt(tab, hit.x, hit.y);
      await cdp.sleep(800);
      return true;
    }
    await cdp.sleep(400);
  }
  return false;
}

// 成功后小红书原地清空表单、URL 不变，所以同时看三个信号
async function waitSuccess(tab, timeoutMs = 45000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const r = await tab.eval(`(() => {
      if (!location.href.includes('/publish/publish')) return 'left';
      const toast = [...document.querySelectorAll('.d-message,.d-toast,[class*=toast],[class*=message]')]
        .filter(e => e.getClientRects().length)
        .map(e => (e.innerText||'').trim()).find(t => t.includes('成功'));
      if (toast) return 'toast:' + toast.slice(0, 30);
      const title = document.querySelector("div.d-input input, input[placeholder*='标题']");
      const imgs = document.querySelectorAll('.img-preview-area .pr').length;
      if (!title && imgs === 0) return 'reset';
      return '';
    })()`);
    if (r) return r;
    await cdp.sleep(600);
  }
  throw new Error('点了发布但没等到成功信号（未跳转、无成功提示、表单未复位）');
}

// time 可能是秒/毫秒时间戳，也可能是 "2026-12-06 18:19:00" 字符串，统一成毫秒
const toMs = t => {
  if (typeof t === 'string' && !/^\d+$/.test(t)) return new Date(t.replace(/-/g, '/')).getTime();
  const n = Number(t);
  return n > 1e12 ? n : n * 1000;
};

async function listNotes() {
  const { hits } = await cdp.capture(MANAGER, NOTE_API, 8000);
  const hit = hits.filter(h => h.status === 200 && h.body).pop();
  if (!hit) return null;
  const payload = JSON.parse(hit.body);
  if ((payload.code !== undefined && payload.code !== 0) || !Array.isArray(payload.data?.notes)) return null;
  return payload.data.notes;
}

// 回读：按标题 + 「不在此前列表里」+ 时间窗判定，找到才算 verified。
// 只看标题的话，复刻同名帖会跟旧帖混淆；idsBefore 就是为此而取。
// 新帖在 creator 列表接口里常有 1~2 分钟延迟，所以最多等约 1.5 分钟。
export async function verifyPublished(title, sinceMs, idsBefore = null, attempts = 10) {
  if (!idsBefore) return null;
  let seen = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let notes = null;
    try { notes = await listNotes(); } catch { /* 传输抖动，下一轮再来 */ }
    if (notes) {
      const matched = notes.filter(n => (n.display_title || '').trim() === title.trim() && toMs(n.time) >= sinceMs - 300000);
      const fresh = idsBefore ? matched.filter(n => !idsBefore.has(n.id)) : matched;
      const pool = fresh.length ? fresh : [];
      if (pool.length === 1) {
        return { id: pool[0].id, time: pool[0].time, attempt, exact: true };
      }
      seen = notes.slice(0, 3).map(n => `${n.display_title || '(无标题)'} @${new Date(toMs(n.time)).toLocaleString('zh-CN', { hour12: false })}`);
    }
    await cdp.sleep(3000);
  }
  if (seen.length) adapterOutput.log('  列表最近三条：' + seen.join(' ｜ '));
  return null;
}

// ── 主流程 ────────────────────────────────────────────────────────────
export async function run(args) {
  if (!args.file) {
    adapterOutput.error('用法：xhs publish --file <稿.md> --images <a.jpg,b.jpg> [--tags 标签] [--exec]');
    return 1;
  }
  const draft = loadDraft(args.file);
  const images = checkImages(String(args.images || '').split(',').map(s => s.trim()).filter(Boolean));
  if (args.tags) draft.tags = String(args.tags).split(',').map(s => s.trim()).filter(Boolean);
  if (args.title) draft.title = String(args.title).trim();

  const len = calcTitleLength(draft.title);
  adapterOutput.log(`标题（${len}/20）：${draft.title}`);
  if (len > 20) {
    adapterOutput.error(`标题超长：${len} > 20，平台会直接拒。先改短。`);
    return 1;
  }
  adapterOutput.log(`正文 ${draft.body.length} 字，${draft.body.split('\n').length} 行`);
  adapterOutput.log(`图片 ${images.length} 张：` + images.map(p => basename(p)).join('、'));
  adapterOutput.log(`话题 ${draft.tags.length} 个：` + (draft.tags.map(t => '#' + t).join(' ') || '无'));

  const leak = findLeak(draft.title + '\n' + draft.body);
  if (leak) {
    adapterOutput.error(`正文含不该公开的内容（${leak.label}）：${leak.sample}`);
    return 1;
  }

  if (!args.exec) {
    adapterOutput.log('\n干跑结束。加 --exec 才会真的发。');
    return 0;
  }

  // 发之前记下现有的笔记 ID：回读时只认「之前没有的那条」，同名复刻帖才不会认错
  const startedMs = Date.now();
  let idsBefore = null;
  try {
    const before = await listNotes();
    if (before) idsBefore = new Set(before.map(n => n.id));
    adapterOutput.log(`发前列表 ${idsBefore ? idsBefore.size + ' 条' : '未取到'}（用于回读区分同名旧帖）`);
  } catch { adapterOutput.log('发前列表未取到'); }
  if (!idsBefore) { adapterOutput.error('未确认发布前列表，停止上传与发布。'); return 1; }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    adapterOutput.log('\n打开发布页…');
    await tab.go(PUBLISH_URL);
    await switchToImageTab(tab);
    attempted = true;
    await uploadImages(tab, images);
    await fillTitle(tab, draft.title);
    await cdp.sleep(400);
    await fillBody(tab, draft.body);
    await cdp.sleep(500);
    const unbound = await fillTags(tab, draft.tags);
    if (unbound?.length) { adapterOutput.error(`话题未绑定：${unbound.join('、')}，停止发布，请核对可能已上传的素材。`); return 3; }
    await checkOverflow(tab);

    adapterOutput.log('点发布…');
    await clickPublish(tab);
    await cdp.sleep(1200);
    await confirmDialog(tab);
    const signal = await waitSuccess(tab);
    adapterOutput.log(`提交信号：${signal}`);

    adapterOutput.log('回读笔记列表…');
    const found = await verifyPublished(draft.title, startedMs, idsBefore);
    if (found) {
      const actual = await readNoteContent(found.id).catch(() => null);
      const expectedBody = compactContent(draft.body + draft.tags.map(tag => ` #${tag}`).join(''));
      if (actual && actual.id === String(found.id) && actual.title.trim() === draft.title.trim() && compactContent(actual.body) === expectedBody && actual.images === images.length) {
        adapterOutput.log(`\nverified  笔记 ID ${found.id} 标题、正文、图片数已回读一致 https://www.xiaohongshu.com/explore/${found.id}`);
        return 0;
      }
      adapterOutput.error(`笔记 ${found.id} 已出现，但内容或图片数未获完整确认。先核对结果。`);
    }
    adapterOutput.log('\nsubmitted  已提交但未回读到笔记，去后台核对，先别重发。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('publish-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
