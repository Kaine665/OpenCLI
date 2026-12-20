import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { listTools, withMcp } from '../lib/mcp.mjs';

export async function run() {
  const result = await withMcp(async client => ({ server: client.getServerVersion(), tools: (await listTools(client)).length }), { interactive: true });
  adapterOutput.log(JSON.stringify({ authorized: true, ...result }, null, 2));
  return 0;
}
