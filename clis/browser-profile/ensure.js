import { cli, Strategy } from '@jackwener/opencli/registry';
import { CliError } from '@jackwener/opencli/errors';
import { ensureBrowser, sessionPort } from '../_shared/capabilities/browser.mjs';

const profiles = {
  Store: { port: 9666, 'port-env': 'STORE_CDP_PORT' },
  Overseas: { port: 9665, 'port-env': 'X_CDP_PORT' },
  Publish: { port: 9667, 'port-env': 'XHS_CDP_PORT' },
};

cli({
  site: 'browser-profile',
  name: 'ensure',
  description: 'Check or explicitly start a registered dedicated Chrome profile',
  access: 'write',
  strategy: Strategy.LOCAL,
  browser: false,
  args: [
    { name: 'profile', type: 'string', valueRequired: true, required: true, choices: Object.keys(profiles) },
    { name: 'exec', type: 'boolean', help: 'Start the configured profile when stopped' },
  ],
  func: async ({ profile, exec }) => {
    const config = profiles[profile];
    if (!config) throw new Error('Unknown registered browser profile');
    const result = ensureBrowser({ profile, port: sessionPort(config), execute: exec === true });
    if (result.code !== 0) throw new CliError('PROFILE_UNCONFIRMED', JSON.stringify(result));
    return [result];
  },
});
