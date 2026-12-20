import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 删除已发布笔记。默认 dry-run，--exec 才真删。
// 笔记管理页的 data-impression.noteTarget.value.noteId 提供真实卡片 ID。
// 标题和发布时间辅助核对，删除按钮与确认窗口必须唯一。
import * as cdp from '../lib/cdp.mjs';

const MANAGER = 'https://creator.xiaohongshu.com/new/note-manager';
const NOTE_API = /\/note\/user\/posted/;

async function fetchNotes() {
  const { hits } = await cdp.capture(MANAGER, NOTE_API, 10000);
  const hit = hits.filter(h => h.status === 200 && h.body).pop();
  if (!hit) throw new Error('没抓到笔记列表接口，可能未登录');
  const payload = JSON.parse(hit.body);
  if ((payload.code !== undefined && payload.code !== 0) || !Array.isArray(payload.data?.notes) || payload.data.page !== -1) throw new Error('笔记列表失败或未确认已完整读取，不能判断删除结果。');
  return payload.data.notes;
}

// 卡片上的时间是「2026-12-06 18:10」这种：补零、精确到分钟，不用 toLocaleString（会给 2026-12-6 18:10:00）
const fmt = t => {
  const d = new Date(t);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function noteIdFromImpression(value) {
  try { return JSON.parse(value)?.noteTarget?.value?.noteId ?? null; }
  catch { return null; }
}

// 选择与点击在同一页面求值内完成，避免视口变化后点击错误坐标。
export function cardAction(id, title, time, click) {
  const cards = [...document.querySelectorAll('.note-card')].filter(e => e.getClientRects().length);
  const matched = cards.filter(card => noteIdFromImpression(card.getAttribute('data-impression')) === id);
  if (matched.length !== 1) return { count:matched.length };
  const card = matched[0];
  if (card.querySelector('.note-card__title')?.innerText.trim() !== title || (time && card.querySelector('.note-card__time')?.innerText.trim() !== time)) return { count:1, mismatch:true };
  const buttons = [...card.querySelectorAll('.note-card__action-btn--del')].filter(e => e.getClientRects().length);
  if (buttons.length !== 1) return { count:1, noBtn:true };
  if (click) {
    if (visibleDialogs().length) return { count:1, existingDialog:true };
    buttons[0].click();
  }
  return { count:1, ready:true };
}

function visibleDialogs() {
  return [...document.querySelectorAll('[role=dialog],[class*=modal],[class*=dialog]')].filter(e=>e.getClientRects().length && e.querySelector('button,[role=button],[class*=btn]') && (e.innerText || '').trim());
}

export function confirmAction() {
  const candidates = new Set();
  for (const dialog of visibleDialogs()) {
    const text = (dialog.innerText || '').trim();
    if (!text.includes('删除') || !text.includes('笔记')) continue;
    for (const button of dialog.querySelectorAll('button,[role=button],[class*=btn]')) {
      if (button.getClientRects().length && ['确认删除','删除','确定删除','确定'].includes((button.innerText || '').trim())) candidates.add(button);
    }
  }
  if (candidates.size !== 1) return { count:candidates.size };
  const button = [...candidates][0];
  const text = button.innerText.trim();
  button.click();
  return { count:1, text };
}

function cardExpression(id, title, time, click) {
  return `(() => { const noteIdFromImpression = ${noteIdFromImpression.toString()}; const visibleDialogs = ${visibleDialogs.toString()}; return (${cardAction.toString()})(${JSON.stringify(id)},${JSON.stringify(title)},${JSON.stringify(time)},${click}); })()`;
}

async function locateCard(tab, id, title, timeText, timeoutMs = 60000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const hit = await tab.eval(cardExpression(id,title,timeText,false));
    if (hit.ready) return hit;
    if (hit.count > 1) throw new Error(`页面上有 ${hit.count} 张卡片命中同一笔记 ID，停止操作`);
    if (hit.mismatch) throw new Error('笔记 ID 对应的标题或发布时间与实际列表不一致');
    if (hit.noBtn) throw new Error('找到卡片但没有删除按钮');
    await cdp.sleep(400);
  }
  throw new Error(`没在笔记管理页找到「${title}」这张卡片`);
}

async function confirmDelete(tab) {
  const end = Date.now() + 6000;
  while (Date.now() < end) {
    const hit = await tab.eval(`(() => { const visibleDialogs = ${visibleDialogs.toString()}; return (${confirmAction.toString()})(); })()`);
    if (hit.count > 1) throw new Error('出现多个删除确认按钮，停止操作');
    if (hit.text) return hit.text;
    await cdp.sleep(400);
  }
  return null;
}

export async function run(args) {
  if (!args.note) {
    adapterOutput.error('用法：xhs rm --note <笔记ID> [--exec]');
    return 1;
  }
  const id = String(args.note);

  let notes;
  try { notes = await fetchNotes(); } catch (e) { adapterOutput.error(e.message); return 1; }
  const matches = notes.filter(n => n.id === id);
  const target = matches.length === 1 ? matches[0] : null;
  if (!target) {
    adapterOutput.error(`笔记列表里没有 ${id}（可能已删，或不在当前账号）`);
    adapterOutput.log(`当前在架：${notes.map(n => n.id).join('、') || '(空)'}`);
    return 1;
  }
  const title = (target.display_title || '').trim();
  const timeText = target.time ? fmt(target.time) : '';
  if (!title) { adapterOutput.error('这条笔记没有标题，无法可靠定位卡片，中止'); return 1; }

  adapterOutput.log(`目标：${id}`);
  adapterOutput.log(`  标题：${title}`);
  adapterOutput.log(`  发布：${timeText}`);
  adapterOutput.log(`  现状：${target.status ?? '-'}  阅读 ${target.view_count ?? '-'}  点赞 ${target.likes ?? '-'}`);

  const tab = await cdp.Tab.open();
  let attempted = false;
  try {
    adapterOutput.log('\n打开笔记管理页…');
    await tab.go(MANAGER);
    await cdp.waitFor(tab, `document.querySelectorAll('.note-card').length > 0`, 20000, '笔记管理页加载');
    try {
      await locateCard(tab, id, title, timeText, 30000);
    } catch (error) {
      if (!error.message.startsWith('没在笔记管理页找到')) throw error;
      // 刚发布的笔记，管理页比接口更慢；刷新一次再等
      adapterOutput.log('  列表里还没有这张卡片，刷新一次…');
      await tab.go(MANAGER);
      await cdp.waitFor(tab, `document.querySelectorAll('.note-card').length > 0`, 20000, '笔记管理页刷新');
      await locateCard(tab, id, title, timeText, 30000);
    }
    if (!args.exec) {
      adapterOutput.log(`\n干跑结束：实际页面卡片 ID、标题和发布时间已核对。加 --exec 才执行删除。`);
      return 0;
    }
    adapterOutput.log('  命中唯一卡片，点删除…');
    attempted = true;
    const clicked = await tab.eval(cardExpression(id,title,timeText,true));
    if (!clicked.ready) throw new Error('点击前未能重新确认同一笔记及唯一删除按钮。');
    const word = await confirmDelete(tab);
    if (!word) throw new Error('点了删除但没出现确认弹窗');
    adapterOutput.log(`  二次确认：${word}`);

    adapterOutput.log('回读列表核对…');
    for (let i = 0; i < 8; i++) {
      await cdp.sleep(2000);
      const now = await fetchNotes().catch(() => null);
      if (!now) continue;
      if (!now.find(n => n.id === id)) {
        const currentIds = new Set(now.map(n => n.id));
        if (notes.some(n => n.id !== id && !currentIds.has(n.id))) { adapterOutput.error('目标已消失，但另有笔记从列表消失，需核对实际结果。'); return 3; }
        adapterOutput.log(`\nverified  笔记 ${id} 已从列表消失（剩 ${now.length} 条）`);
        return 0;
      }
    }
    adapterOutput.log('\nsubmitted  已提交删除但列表里还在，去后台核对，先别重试。');
    return 3;
  } catch (e) {
    adapterOutput.error('\nfailed  ' + e.message);
    try { adapterOutput.error('现场：' + await tab.dump('rm-fail', e)); } catch {}
    return attempted ? 3 : 1;
  } finally {
    await tab.close();
  }
}
