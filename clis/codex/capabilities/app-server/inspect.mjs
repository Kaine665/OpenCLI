import { options, pagination, print, text, threadId } from '../lib/input.mjs';
import { serverVersion, withServer } from './client.mjs';
import { account, readThread, summary, visibleSources } from './reference.mjs';

export async function run(args,context) {
  const slug=context.ability.slug;
  if(slug==='app_server_version'){options(args);print({version:serverVersion()});return 0;}
  const transport=['transport','socket'];
  return withServer(context,args,async client=>{
    if(slug==='whoami' || slug==='maintain_session'){
      options(args,transport);const state=await account(client);
      if(slug==='maintain_session'&&state.loggedIn){
        const limits=await client.request('account/rateLimits/read');
        const after=await account(client);
        if(!limits.rateLimits||!after.loggedIn||after.identity!==state.identity)throw new Error('实时账号授权查询未通过。');
        state.verified=true;
      }
      print(state);return state.loggedIn?0:2;
    }
    if(slug==='rate_limits'){
      options(args,transport);const result=await client.request('account/rateLimits/read');
      if(!result.rateLimits)throw new Error('未返回账号额度信息。');print(result);return 0;
    }
    if(slug==='thread_detail'){
      options(args,[...transport,'thread']);print(summary(await readThread(client,threadId(args.thread))));return 0;
    }
    if(slug==='list_threads'){
      options(args,[...transport,'limit','cursor','archived','search','cwd']);
      if(args.archived!==undefined&&args.archived!==true)throw new Error('--archived 须为独立开关。');
      const result=await client.request('thread/list',{...pagination(args),currentAccountOnly:true,sourceKinds:visibleSources,archived:args.archived===true,...(args.search===undefined?{}:{searchTerm:text(args.search,'search')}),...(args.cwd===undefined?{}:{cwd:text(args.cwd,'cwd')})});
      if(!Array.isArray(result.data))throw new Error('会话列表结构不符。');print({data:result.data.map(summary),nextCursor:result.nextCursor??null,backwardsCursor:result.backwardsCursor??null});return 0;
    }
    if(slug==='list_models'){
      options(args,[...transport,'limit','cursor']);const result=await client.request('model/list',pagination(args));
      if(!Array.isArray(result.data))throw new Error('模型列表结构不符。');print(result);return 0;
    }
    if(slug==='list_loaded_threads'){
      options(args,[...transport,'limit','cursor']);print(await client.request('thread/loaded/list',pagination(args)));return 0;
    }
    options(args,[...transport,'thread','turn','limit','cursor']);
    const id=threadId(args.thread);await readThread(client,id);
    const method={list_turns:'thread/turns/list',list_items:'thread/items/list',list_queue:'thread/queue/list'}[slug];
    if(!method)throw new Error('未登记的 App Server 读取能力。');
    if(args.turn!==undefined&&slug!=='list_items')throw new Error('--turn 仅用于 list-items。');
    const result=await client.request(method,{threadId:id,...pagination(args),...(args.turn===undefined?{}:{turnId:threadId(args.turn)})});
    if(!Array.isArray(result.data))throw new Error('分页结构不符。');print(result);return 0;
  });
}
