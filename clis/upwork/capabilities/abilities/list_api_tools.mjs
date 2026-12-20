import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { listTools, withMcp } from '../lib/mcp.mjs';

export async function run() {
  const result = await withMcp(async client => ({ server: client.getServerVersion(), tools: await listTools(client) }));
  adapterOutput.log(JSON.stringify(result, null, 2));
  return 0;
}
