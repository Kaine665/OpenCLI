import { join } from 'node:path';
import { readYaml } from '../../../_shared/capabilities/registry.mjs';
import { options, print, prompt, text, threadId } from '../lib/input.mjs';
import { authStatus, native, requireVersion } from './native.mjs';
import { AppServerClient, serverVersion } from '../app-server/client.mjs';
import { allPages, requireAccount, targetThread } from '../app-server/reference.mjs';

export async function run(args,context) {
  const slug=context.ability.slug,queue=slug==='queue_message';
  options(args,['thread','account','transport','socket','exec','confirm-idle',...(queue?['prompt','prompt-file','expect-model']:[])]);
  requireVersion(context);
  if(!authStatus().loggedIn)throw new Error('独立 Codex CLI 尚未登录。');
  const sources=readYaml(join(context.directory,'implementations.yaml')).sources;
  const expected=sources[context.implementation.sources[1].ref].version;
  if(serverVersion()!==expected)throw new Error('用于独立结果核对的 App Server 版本变化。');
  const id=threadId(args.thread),input=queue?prompt(args):null;
  // 所有状态变更由 CLI 完成。App Server 仅作为只读目标与结果观察者。
  const observer=new AppServerClient({transport:args.transport,socket:args.socket});
  try{
    await observer.initialize();const identity=await requireAccount(observer,args),before=await targetThread(observer,id);
    if(queue&&args['expect-model']!==undefined&&before.thread.model!==text(args['expect-model'],'expect-model'))throw new Error('目标会话实际模型与 --expect-model 不一致，已阻止排队。');
    if(queue&&before.archived)throw new Error('目标已归档，请先恢复。');
    if(slug==='archive_thread'&&before.thread.status?.type==='active')throw new Error('目标会话正在运行。');
    const preview={provider:'cli',action:slug,threadId:id,archived:before.archived,observedStatus:before.thread.status?.type??null,promptCharacters:input===null?null:[...input].length,model:before.thread.model??null,mayAutoExecute:queue};
    if(!args.exec){print({status:'dry-run',...preview});return 0;}
    if(slug==='archive_thread'&&before.thread.status?.type==='notLoaded'&&args['confirm-idle']!==true)throw new Error('请确认目标会话空闲并指定 --confirm-idle。');
    let submissionId=null;
    try{
      if(queue){
        const result=native(['queue','--thread',id,'--message',input]);
        const receipt=/^Queued message ([a-f\d-]+) for thread ([a-f\d-]+)\.$/i.exec(result.stdout);
        if(result.code!==0||!receipt||threadId(receipt[2])!==id)throw new Error('CLI 未返回目标会话的明确排队回执。');
        submissionId=threadId(receipt[1]);
        const after=await allPages(observer,'thread/queue/list',{threadId:id});
        if(after.filter(item=>item.id===submissionId&&item.input?.filter(part=>part.type==='text').map(part=>part.text).join('')===input).length!==1)throw new Error('独立核对未找到唯一排队消息，可能已开始处理。');
      }else{
        const archive=slug==='archive_thread';
        if(before.archived!==archive)native([archive?'archive':'unarchive',id]);
        if((await targetThread(observer,id)).archived!==archive)throw new Error('独立核对的归档状态与预期不符。');
      }
      if(await requireAccount(observer,args)!==identity)throw new Error('执行后账号身份变化。');
      print({status:'completed',...preview,submissionId,resultVerified:true});return 0;
    }catch(error){print({status:'pending-confirmation',...preview,submissionId,reason:error.message,retry:'先核对会话或队列实际状态，避免重复操作。'});return 3;}
  }finally{observer.close();}
}
