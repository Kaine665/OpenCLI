import { threadId, text } from '../lib/input.mjs';

export const visibleSources=['cli','vscode','exec','appServer'];

export async function account(client) {
  const result=await client.request('account/read',{refreshToken:false});
  return {loggedIn:!!result.account,identity:result.userId??null,email:result.account?.email??null,type:result.account?.type??null,plan:result.account?.planType??null};
}

export async function requireAccount(client,args) {
  const expected=text(args.account??process.env.UPA_CODEX_ACCOUNT,'account');
  const observed=await account(client);
  if(!observed.loggedIn||(!observed.identity&&!observed.email)||![observed.identity,observed.email].includes(expected))throw new Error('没有确认真实账号与预期账号一致。');
  return observed.identity??observed.email;
}

export async function readThread(client,id) {
  const result=await client.request('thread/read',{threadId:threadId(id),includeTurns:false});
  if(result.thread?.id!==id)throw new Error('返回的会话 ID 不匹配。');
  return result.thread;
}

export async function targetThread(client,id) {
  const target=await readThread(client,id);
  // 本地历史可能包含其他账号的记录，所有写操作要求当前账号可见。
  const lookup={currentAccountOnly:true,includedThreadIds:[id],sourceKinds:visibleSources,limit:10};
  const [active,archived]=await Promise.all([client.request('thread/list',{...lookup,archived:false}),client.request('thread/list',{...lookup,archived:true})]);
  const isActive=active.data?.some(thread=>thread.id===id),isArchived=archived.data?.some(thread=>thread.id===id);
  if(isActive===isArchived)throw new Error('无法唯一确认目标会话属于当前账号及其归档状态。');
  return {thread:target,archived:isArchived};
}

export function summary(thread) {
  const {id,name,cwd,model,source,status,createdAt,updatedAt,preview,forkedFromId,canAcceptDirectInput}=thread;
  return {id,name,cwd,model,source,status,createdAt,updatedAt,preview,forkedFromId,canAcceptDirectInput};
}

export async function allPages(client,method,params) {
  const data=[];const cursors=new Set();let cursor;
  do {
    const result=await client.request(method,{...params,limit:100,...(cursor?{cursor}:{})});
    if(!Array.isArray(result.data))throw new Error(`${method} 分页结构不符。`);
    data.push(...result.data);cursor=result.nextCursor;
    if(cursor&&cursors.has(cursor))throw new Error(`${method} 返回重复游标。`);
    if(cursor)cursors.add(cursor);
  }while(cursor);
  return data;
}

export function userText(item) {
  return item?.type==='userMessage'&&Array.isArray(item.content)?item.content.filter(part=>part.type==='text').map(part=>part.text).join(''):null;
}

export async function readTurnItems(client,thread,turn) {
  const rows=await allPages(client,'thread/items/list',{threadId:thread,turnId:turn,sortDirection:'asc'});
  if(rows.some(row=>row.turnId!==turn))throw new Error('回读包含不属于指定 turn 的条目。');
  return rows.map(row=>row.item);
}
