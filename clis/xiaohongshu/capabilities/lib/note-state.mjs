import * as cdp from './cdp.mjs';

export const compactContent = value => String(value ?? '').replace(/[\s\u200B-\u200D\uFEFF]+/g, '');

export async function readNoteContent(id) {
  const tab = await cdp.Tab.open();
  try {
    await tab.go(`https://creator.xiaohongshu.com/publish/update?id=${encodeURIComponent(id)}&noteType=normal`);
    await cdp.waitFor(tab, `(() => { const t=document.querySelector('div.d-input input'); const b=document.querySelector('div.ql-editor, [contenteditable=true]'); return !!t && !!b && (t.value||'').trim().length>0 && (b.innerText||'').trim().length>0; })()`, 25000, '回读笔记实际内容');
    return await tab.eval(`(() => { const t=document.querySelector('div.d-input input'); const b=document.querySelector('div.ql-editor, [contenteditable=true]'); return { title:t.value, body:b.innerText, images:document.querySelectorAll('.img-preview-area .pr').length, id:new URL(location.href).searchParams.get('id') }; })()`);
  } finally { await tab.close(); }
}
