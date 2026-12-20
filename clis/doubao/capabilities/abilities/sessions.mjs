import { envelope, exportSession, native, options, print, requireVersion, sessionId } from '../lib/native.mjs';

export async function run(args, context) {
  requireVersion(context);
  if (context.ability.slug === 'export_session') {
    options(args, ['session']);
    print(exportSession(sessionId(args.session)));
    return 0;
  }
  options(args, ['limit', 'all', 'cursor']);
  if (args.all !== undefined && args.all !== true) throw new Error('--all 须为独立开关。');
  if (args.all && args.limit !== undefined) throw new Error('--all 与 --limit 不能同时使用。');
  if (args.limit !== undefined && (typeof args.limit !== 'string' || !/^\d+$/.test(args.limit) || Number(args.limit) < 1 || !Number.isSafeInteger(Number(args.limit)))) throw new Error('--limit 须为正整数。');
  if (args.cursor !== undefined && (typeof args.cursor !== 'string' || !args.cursor || args.cursor.startsWith('--'))) throw new Error('--cursor 须为非空游标。');
  const command = ['--list', '--json'];
  if (args.all) command.push('--all');
  if (args.limit) command.push('--limit', args.limit);
  if (args.cursor) command.push('--cursor', args.cursor);
  const data = envelope(native(command, { timeout: args.all ? 180_000 : 60_000 }), '查询会话', 'session_list').result;
  if (!Array.isArray(data.sessions) || data.count !== data.sessions.length || data.sessions.some(session => typeof session.session_id !== 'string') || typeof data.has_more !== 'boolean') throw new Error('会话列表结构不符。');
  print(data);
  return 0;
}
