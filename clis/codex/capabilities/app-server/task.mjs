import { options, print, prompt, sandbox, text, threadId, timeout, workspace } from '../lib/input.mjs';
import { withServer } from './client.mjs';
import { readThread, readTurnItems, requireAccount, targetThread, userText } from './reference.mjs';

export async function run(args,context) {
  options(args,['transport','socket','thread','prompt','prompt-file','workspace','account','model','sandbox','timeout','confirm-idle','exec']);
  const creating=context.ability.slug==='start_thread';
  if(creating&&args.thread!==undefined)throw new Error('新建会话不能指定已有会话 ID。');
  const input=prompt(args),mode=sandbox(args),duration=timeout(args),model=args.model===undefined?undefined:text(args.model,'model');
  return withServer(context,args,async client=>{
    const identity=await requireAccount(client,args);
    let id=creating?null:threadId(args.thread),turnId=null;
    const target=creating?null:await targetThread(client,id);
    if(target?.archived)throw new Error('目标会话已归档，请先恢复。');
    if(target?.thread.status?.type==='active')throw new Error('目标会话正在运行，请使用排队或实时控制能力。');
    if(id===process.env.CODEX_THREAD_ID)throw new Error('不能在当前执行本命令的会话内再次启动自身 turn。');
    const cwd=workspace(args,target?.thread.cwd);
    const preview={provider:'app-server',action:context.ability.slug,threadId:id,workspace:cwd,sandbox:mode,model:model??null,promptCharacters:[...input].length,observedStatus:target?.thread.status?.type??null,transport:client.transport};
    if(!args.exec){print({status:'dry-run',...preview});return 0;}
    if(!creating&&target.thread.status?.type==='notLoaded'&&args['confirm-idle']!==true)throw new Error('独立 App Server 无法判断桌面端是否仍在运行该会话，请确认目标空闲并指定 --confirm-idle。');
    const settings={cwd,sandbox:mode,approvalPolicy:'never',...(model?{model}:{})};
    try{
      if(creating){const result=await client.request('thread/start',{...settings,ephemeral:false});id=threadId(result.thread?.id);}
      else {const result=await client.request('thread/resume',{...settings,threadId:id,excludeTurns:true});if(result.thread?.id!==id)throw new Error('恢复返回不同的会话 ID。');}
      const started=await client.request('turn/start',{threadId:id,input:[{type:'text',text:input}]});
      turnId=threadId(started.turn?.id);
      const completed=started.turn.status==='completed'?started.turn:await client.waitTurn(id,turnId,duration);
      if(completed.status!=='completed')throw new Error(`指定 turn 结束状态为 ${completed.status}。`);
      const items=await readTurnItems(client,id,turnId);
      const responses=items.filter(item=>item.type==='agentMessage').map(item=>item.text).filter(value=>typeof value==='string');
      if(!items.some(item=>userText(item)===input)||!responses.length)throw new Error('指定 turn 的实际回读未找到本次提示词及回复。');
      await readThread(client,id);
      if(await requireAccount(client,args)!==identity)throw new Error('执行后账号身份变化。');
      print({status:'completed',provider:'app-server',threadId:id,turnId,response:responses.at(-1),historyVerified:true,toolItems:items.filter(item=>!['userMessage','agentMessage','reasoning'].includes(item.type)).map(item=>item.type)});return 0;
    }catch(error){print({status:'pending-confirmation',provider:'app-server',threadId:id,turnId,reason:error.message,retry:'先核对目标会话及 turn 的持久化结果，避免重复发送。'});return 3;}
  });
}
