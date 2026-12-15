import { getEnv } from '../../../core/config/env.js';
import { issueSessionToken } from './session-token.js';

/** Dev helper: `bun run dev:station-token ST-001` prints a signed `qr_session_token` for that station. */
const code = process.argv[2];
if (!code) {
  console.error('Usage: bun run dev:station-token <station_code>   e.g. ST-001');
  process.exit(1);
}
console.log(issueSessionToken(getEnv().AUTH_SECRET, code));
