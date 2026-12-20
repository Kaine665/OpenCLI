import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { envelope, exportSession, native, options, print, requireAccount, requireVersion, sessionId } from '../lib/native.mjs';

function taskInput(args, resume) {
  options(args, ['prompt', 'prompt-file', 'workspace', 'model', 'effort', 'permission-mode', 'session', 'account', 'timeout', 'exec']);
  if ((args.prompt === undefined) === (args['prompt-file'] === undefined)) throw new Error('需要且只能指定 --prompt 或 --prompt-file。');
  const file = args['prompt-file'];
  if (file !== undefined && (typeof file !== 'string' || !file.trim())) throw new Error('--prompt-file 须为文件路径或 -（标准输入）。');
  const prompt = file === undefined ? args.prompt : readFileSync(file === '-' ? 0 : resolve(file), 'utf8');
  if (typeof prompt !== 'string' || !prompt.trim() || Buffer.byteLength(prompt, 'utf8') > 1024 * 1024 || [...prompt].length > 262_144) throw new Error('提示词须非空，且不超过豆包 CLI 的 UTF-8 及字符数限制。');
  if (args.workspace !== undefined && typeof args.workspace !== 'string') throw new Error('--workspace 须为目录路径。');
  const workspace = resolve(args.workspace ?? process.cwd());
  if (!statSync(workspace).isDirectory()) throw new Error('任务工作区必须是已存在的目录。');
  if (!resume && args.session !== undefined) throw new Error('继续会话请使用 resume-task。');
  const session = resume ? sessionId(args.session) : null;
  const permission = args['permission-mode'] ?? 'ask_always';
  if (!['ask_always', 'ask_risky', 'always_allow'].includes(permission)) throw new Error('权限模式必须为 ask_always、ask_risky 或 always_allow。');
  if (args.model !== undefined && (typeof args.model !== 'string' || !args.model.trim() || args.model.startsWith('--'))) throw new Error('--model 须为有效名称或 ID。');
  if (args.effort !== undefined && !['none','minimal','low','medium','high','xhigh','max'].includes(args.effort)) throw new Error('--effort 无效。');
  const timeout = args.timeout === undefined ? 900 : Number(args.timeout);
  if (args.timeout !== undefined && (typeof args.timeout !== 'string' || !/^\d+$/.test(args.timeout) || !Number.isSafeInteger(timeout) || timeout < 1 || timeout > 2_147_483)) throw new Error('--timeout 须为有效正整数秒数。');
  return { prompt, workspace, session, permission, timeout, model: args.model, effort: args.effort };
}

function confirmModel(input) {
  if (!input.model && !input.effort) return;
  const { models } = envelope(native(['model','list','--json']), '核对模型', 'model_list').result;
  if (!Array.isArray(models)) throw new Error('无法核对模型列表。');
  const matches = input.model ? models.filter(model => model.id === input.model || model.name === input.model) : models.filter(model => model.is_default === true);
  if (matches.length !== 1) throw new Error('模型未找到或名称不唯一，请先查看 list-models。');
  if (input.effort && !matches[0].efforts?.includes(input.effort)) throw new Error('指定推理强度不适用于该模型。');
  input.model = matches[0].id;
}

export async function run(args, context) {
  requireVersion(context);
  const input = taskInput(args, context.ability.slug === 'resume_task');
  const account = requireAccount(args);
  confirmModel(input);
  const previous = input.session ? exportSession(input.session) : [];
  const preview = { account, workspace: input.workspace, session: input.session, model: input.model ?? null, effort: input.effort ?? null, permissionMode: input.permission, promptCharacters: [...input.prompt].length, previousTurns: previous.length };
  if (!args.exec) { print({ status: 'dry-run', ...preview }); return 0; }
  const command = ['-C', input.workspace];
  if (input.session) command.push('--resume', input.session);
  command.push('-p', '-', '--permission-mode', input.permission, '--json');
  if (input.model) command.push('--model', input.model);
  if (input.effort) command.push('--effort', input.effort);
  let result;
  try {
    result = envelope(native(command, { input: input.prompt, timeout: input.timeout * 1000 }), '执行豆包任务', 'text');
    const id = sessionId(result.session_id);
    if (input.session && id !== input.session) throw new Error('返回的会话与指定会话不一致。');
    if (typeof result.result.content !== 'string') throw new Error('任务结果不是有效文本。');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await delay(1000);
      const history = exportSession(id);
      const appended = history.slice(previous.length);
      if (history.length > previous.length && appended.filter(turn => turn.query === input.prompt && turn.response === result.result.content).length === 1) {
        if (requireAccount(args) !== account) throw new Error('操作后的账号与预期不一致。');
        print({ status: 'completed', sessionId: id, response: result.result.content, toolCalls: result.tool_calls ?? [], toolCallsTruncated: result.tool_calls_truncated ?? null, historyVerified: true, turnsBefore: previous.length, turnsAfter: history.length });
        return 0;
      }
    }
    throw new Error('会话回读尚未确认本次提示词及响应。');
  } catch (error) {
    print({ status: 'pending-confirmation', sessionId: result?.session_id ?? input.session, reason: error.message, retry: '先通过会话列表及历史核对本次任务，避免重复提交。' });
    return 3;
  }
}
