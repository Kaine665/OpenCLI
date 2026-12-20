import { ensureBrowser, sessionPort } from './browser.mjs';
import { output } from './output.mjs';
export async function maintainSession(context, checkOnly = false) {
  const { session, platform, checkIdentity } = context;
  if (!session) throw new Error('No dedicated browser session configured.');
  const port = sessionPort(session);
  const browser = ensureBrowser({ profile: session.profile, port });
  const report = { platform, profile: session.profile, port, mode: checkOnly ? 'check' : 'maintain', profileStatus: browser.status };
  if (browser.status !== 'ready') return { ...report, status: 'profile-unconfirmed', code: 2, reason: browser.reason ?? 'Start the configured profile first.' };
  const identity = await checkIdentity();
  report.sessionCheck = { identity, identityMatched: !!session['expected-identity'] && identity === session['expected-identity'] };
  return { ...report, status: report.sessionCheck.identityMatched ? 'authenticated' : 'account-unconfirmed', code: report.sessionCheck.identityMatched ? 0 : 2 };
}
export async function runSessionMaintenance(args, context) {
  const result = await maintainSession(context, !!args.check);
  output.log(JSON.stringify(result, null, 2));
  return result.code;
}
