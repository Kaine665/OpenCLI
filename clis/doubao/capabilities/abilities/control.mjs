import { auth, native, options, print, requireAccount, requireVersion, serviceStatus } from '../lib/native.mjs';

export async function run(args, context) {
  const slug = context.ability.slug;
  options(args, slug === 'logout' ? ['account', 'exec', 'confirm-stop-tasks'] : ['account', 'exec']);
  requireVersion(context);
  if (slug === 'authorize') {
    const before = auth(true);
    const expected = args.account ?? process.env.UPA_DOUBAO_ACCOUNT;
    if (expected !== undefined && (typeof expected !== 'string' || !/^\d+$/.test(expected))) throw new Error('--account 须为预期用户ID。');
    if (before.loggedIn === true) {
      if (expected && before.identity !== expected) throw new Error('当前账号与预期账号不一致。');
      print({ status: 'already-authenticated', ...before });
      return 0;
    }
    if (!args.exec) { print({ status: 'dry-run', action: 'login', before }); return 0; }
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('登录需要交互终端，请在终端中执行。');
    try {
      const result = native(['login'], { interactive: true, timeout: 0 });
      const after = auth(true);
      const matched = result.code === 0 && after.loggedIn === true && (!expected || after.identity === expected);
      print({ status: matched ? 'authenticated' : 'pending-confirmation', ...after });
      return matched ? 0 : 3;
    } catch (error) { print({ status: 'pending-confirmation', reason: error.message }); return 3; }
  }
  const account = requireAccount(args);
  const before = serviceStatus();
  if (before.running === null) throw new Error('服务状态未知，暂不能执行生命周期操作。');
  if (!args.exec) { print({ status: 'dry-run', action: slug, account, serviceRunning: before.running }); return 0; }
  if (slug === 'logout') {
    if (args['confirm-stop-tasks'] !== true) throw new Error('退出账号会停止当前账号任务，须显式指定 --confirm-stop-tasks。');
    if (before.running) throw new Error('当前存在运行中的服务，请先确认并单独停止服务后再退出账号。');
    let reason;
    try { if (native(['logout']).code !== 0) reason = '退出命令返回失败'; }
    catch (error) { reason = error.message; }
    try {
      const after = auth(true);
      print({ status: after.loggedIn === false ? 'logged-out' : 'pending-confirmation', reason, after });
      return after.loggedIn === false ? 0 : 3;
    } catch (error) { print({ status: 'pending-confirmation', reason: error.message }); return 3; }
  }
  const start = slug === 'start_service';
  if (before.running === start) { print({ status: 'already-in-target-state', ...before }); return 0; }
  let reason;
  try { if (native([start ? '--service-start' : '--service-stop'], { timeout: 120_000 }).code !== 0) reason = '服务命令返回失败'; }
  catch (error) { reason = error.message; }
  try {
    const after = serviceStatus();
    const matched = after.running === start && requireAccount(args) === account;
    print({ status: matched ? 'completed' : 'pending-confirmation', reason, before, after });
    return matched ? 0 : 3;
  } catch (error) { print({ status: 'pending-confirmation', reason: error.message, before }); return 3; }
}
