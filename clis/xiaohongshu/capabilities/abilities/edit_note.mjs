import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 改动已发布笔记。默认 dry-run，--exec 才提交。
// 编辑入口：creator.xiaohongshu.com/publish/update?id=<笔记ID>&noteType=normal
// 改标题/正文会重新过审，历史流量不清零但会断档，所以每次改动都要回读确认。
import { readFileSync } from 'node:fs';
import { calcTitleLength, normalizeContent, findLeak } from '../lib/text.mjs';
import * as cdp from '../lib/cdp.mjs';
import { compactContent, readNoteContent } from '../lib/note-state.mjs';

const UPDATE_URL = id => `https://creator.xiaohongshu.com/publish/update?id=${id}&noteType=normal`;
const MANAGER = 'https://creator.xiaohongshu.com/new/note-manager';
const NOTE_API = /\/note\/user\/posted/;

function loadDraft(file) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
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
  return { title, body: normalizeContent(rest.join('\n').trim()), tags };
}

const q = (sel, idx = 0) => `(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.getClientRects().length); const el=els[${idx}]; if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()`;

async function clickAt(tab, x, y) {
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.sleep(60);
  await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 });
  await cdp.sleep(50);
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0 });
}

async function pressKey(tab, key, code, vk, modifiers = 0) {
  await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
  await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
}

async function typeText(tab, text, [min, max] = [40, 120]) {
  for (const ch of text) {
    await tab.send('Input.insertText', { text: ch });
    await cdp.sleep(min + Math.random() * (max - min));
  }
}

async function replaceTitle(tab, title) {

  const sel = "div.d-input input, input[placeholder*='标题']";
  const ok = await tab.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.focus(); el.select && el.select(); return document.activeElement === el; })()`);
  if (!ok) throw new Error('找不到标题输入框');
  await pressKey(tab, 'Backspace', 'Backspace', 8);
  await cdp.sleep(300);
  await typeText(tab, title);
  await cdp.sleep(300);
  const val = await tab.eval(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); return el ? el.value : ''; })()`);
  if (val.trim() !== title.trim()) throw new Error(`标题写入失败：当前「${val.slice(0, 20)}」`);
}

async function replaceBody(tab, body) {
  const box = await tab.eval(q("[contenteditable='true'], div.ql-editor"));
  if (!box) throw new Error('找不到正文输入框');
  await clickAt(tab, box.x, box.y);
  await cdp.sleep(200);
  // Trusted Types 下不能赋 innerHTML，用全选 + 删除
  await pressKey(tab, 'a', 'KeyA', 65, 2);
  await pressKey(tab, 'Backspace', 'Backspace', 8);
  await cdp.sleep(300);
  await typeText(tab, body, [25, 90]);
  await cdp.sleep(400);
  const actual = await tab.eval(`(() => { const el=document.querySelector("[contenteditable='true'], div.ql-editor"); return el?.innerText||''; })()`);
  if (compactContent(actual) !== compactContent(body)) throw new Error('正文写入与预期内容不符');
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
  if (!box) throw new Error('提交按钮一直不可点');

  // 宿主是闭合 Shadow DOM，看不到里面两个按钮的真实位置：
  // 双按钮时「发布」在右侧（约 62%），单按钮时在中心；只尝试一次。
  const fractions = box.draftDisabled === 'false' ? [0.62] : [0.5];
  for (const f of fractions) {
    await clickAt(tab, box.x + box.w * f, box.y + box.h / 2);
    await cdp.sleep(1500);
    const changed = await tab.eval(`(() => {
      if (!location.href.includes('/publish/update')) return 'left';
      const dlg = [...document.querySelectorAll('[class*=modal],[class*=dialog],[role=dialog]')].some(e => e.getClientRects().length);
      const toast = [...document.querySelectorAll('.d-message,.d-toast,[class*=toast],[class*=message]')].some(e => e.getClientRects().length);
      return dlg ? 'dialog' : (toast ? 'toast' : '');
    })()`);
    if (changed) return f;
  }
  return null;
}

async function confirmDialog(tab) {
  const end = Date.now() + 5000;
  const words = ['确认发布', '确定发布', '继续发布', '立即发布', '确认', '确定'];
  while (Date.now() < end) {
    const hit = await tab.eval(`(() => {
      const ws = ${JSON.stringify(words)};
      for (const b of document.querySelectorAll('button, .d-button, [role=button]')) {
        if (!b.getClientRects().length) continue;
        const t = (b.innerText||'').trim();
        if (!ws.includes(t)) continue;
        const r = b.getBoundingClientRect();
        return {x:r.x+r.width/2, y:r.y+r.height/2, text:t};
      }
      return null;
    })()`);
    if (hit) { await clickAt(tab, hit.x, hit.y); await cdp.sleep(800); return hit.text; }
    await cdp.sleep(400);
  }
  return null;
}

async function waitSuccess(tab, timeoutMs = 45000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const r = await tab.eval(`(() => {
      if (!location.href.includes('/publish/update')) return 'left';
      const toast = [...document.querySelectorAll('.d-message,.d-toast,[class*=toast],[class*=message]')]
        .filter(e => e.getClientRects().length).map(e => (e.innerText||'').trim()).find(t => t.includes('成功'));
      return toast ? 'toast:' + toast.slice(0, 30) : '';
    })()`);
    if (r) return r;
    await cdp.sleep(600);
  }
  throw new Error('提交后没等到成功信号');
}

async function readNote(id) {
  const jsons = await cdp.captureJson(MANAGER, NOTE_API, 8000).catch(() => null);
  if (!jsons) return null;
  const payload = jsons[0].json;
  if ((payload.code !== undefined && payload.code !== 0) || !Array.isArray(payload.data?.notes)) return null;
  return payload.data.notes.find(n => n.id === id) || null;
}

// ── 主流程 ────────────────────────────────────────────────────────────
export async function run(args) {
  if (!args.note) {
    adapterOutput.error('用法：xhs edit --note <笔记ID> [--file <稿.md> | --title <标题>] [--exec]');
    return 1;
  }
  const id = String(args.note);
  const draft = args.file ? loadDraft(args.file) : null;
  const title = args.title ? String(args.title) : draft?.title;
  const body = args.file ? draft.body : null;

  if (!title && !body) {
    adapterOutput.error('没有要改的内容：给 --file 或 --title');
    return 1;
  }
  if (title) {
    const len = calcTitleLength(title);
    adapterOutput.log(`新标题（${len}/20）：${title}`);
    if (len > 20) { adapterOutput.error('标题超长，平台会拒'); return 1; }
  }
  if (body) {
    const leak = findLeak(body);
    if (leak) { adapterOutput.error(`正文含不该公开的内容（${leak.label}）：${leak.sample}`); return 1; }
    adapterOutput.log(`新正文 ${body.length} 字`);
  }
  if (!args.exec) {
    adapterOutput.log(`\n干跑结束：将改笔记 ${id}。加 --exec 才会提交。`);
    return 0;
  }

  // 改之前先确认这条笔记在本账号下，并拿到现标题：
  // 一是防止改错 ID，二是「要改成的标题和现在一样」就不必提交、白挨一次重新审核。
  const before = await readNote(id);
  if (!before) {
    adapterOutput.error(`笔记列表里没有 ${id}，可能已删或不属于当前账号，不改。`);
    return 1;
  }
  const beforeTitle = (before.display_title || '').trim();
  adapterOutput.log(`现状标题：${beforeTitle || '(无标题)'}`);
  if (title && body === null && title.trim() === beforeTitle) {
    adapterOutput.log('\n要改的标题与现状一致，不提交（避免无意义重新审核）。');
    return 0;
  }
  const beforeContent = await readNoteContent(id).catch(() => null);
  if (!beforeContent || beforeContent.id !== id) { adapterOutput.error('未确认修改前笔记实际内容，停止。'); return 1; }

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    adapterOutput.log('\n打开编辑页…');
    await tab.go(UPDATE_URL(id));
    // 判据是「标题框和正文里都已经有旧内容」，不是「元素出现了」——
    // 元素出现但内容还没回填时改标题，会被随后的回填覆盖掉。
    await cdp.waitFor(tab, `(() => {
      const t = document.querySelector("div.d-input input");
      const b = document.querySelector("div.ql-editor, [contenteditable='true']");
      return !!t && !!b && (t.value || '').trim().length > 0 && (b.innerText || '').trim().length > 0;
    })()`, 25000, '编辑页内容加载');

    attempted = true;
    if (title) await replaceTitle(tab, title);
    if (body) await replaceBody(tab, body);

    adapterOutput.log('点提交…');
    await clickPublish(tab);
    await cdp.sleep(1200);
    const dlg = await confirmDialog(tab);
    if (dlg) adapterOutput.log(`  二次确认：${dlg}`);
    adapterOutput.log(`提交信号：${await waitSuccess(tab)}`);

    adapterOutput.log('回读笔记…');
    for (let i = 0; i < 6; i++) {
      const n = await readNoteContent(id).catch(() => null);
      if (n && n.id === id) {
        const nowTitle = n.title.trim();
        if (nowTitle === (title || beforeContent.title).trim() && compactContent(n.body) === compactContent(body ?? beforeContent.body) && n.images === beforeContent.images) {
          adapterOutput.log(`\nverified  笔记 ${id} 标题与正文回读一致`);
          return 0;
        }
        adapterOutput.log(`  回读到旧标题「${nowTitle.slice(0, 20)}」，等待生效…`);
      }
      await cdp.sleep(5000);
    }
    adapterOutput.log('\nsubmitted  已提交但回读标题未更新，去后台核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('edit-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
