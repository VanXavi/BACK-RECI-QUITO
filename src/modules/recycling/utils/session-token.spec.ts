import { issueSessionToken, verifySessionToken } from './session-token.js';

const secret = 'a-test-secret-with-at-least-32-chars!!';

describe('session token', () => {
  it('round-trips and carries the station code', () => {
    const token = issueSessionToken(secret, 'ST-001', 'abcdef0123456789');
    expect(token).toMatch(/^RQ-DEP\|ST-001\|abcdef0123456789\|[0-9a-f]{12}$/);
    expect(verifySessionToken(secret, token)).toEqual({ stationCode: 'ST-001', nonce: 'abcdef0123456789' });
  });
  it('issues a different nonce each time', () => {
    expect(issueSessionToken(secret, 'ST-001')).not.toBe(issueSessionToken(secret, 'ST-001'));
  });
  it('rejects tampering: other secret, other station, other nonce, bad mac', () => {
    const token = issueSessionToken(secret, 'ST-001', 'abcdef0123456789');
    expect(verifySessionToken('another-secret-another-secret-123456', token)).toBeNull();
    expect(verifySessionToken(secret, token.replace('ST-001', 'ST-002'))).toBeNull();
    expect(verifySessionToken(secret, token.replace('abcdef01', 'abcdef02'))).toBeNull();
    expect(verifySessionToken(secret, token.slice(0, -1) + '0')).toBeNull();
  });
  it('rejects malformed input', () => {
    for (const bad of ['', 'x', 'RQ-DEP|ST-001|abc|123', 'RQ-METRO|1|abcdef0123456789|aaaaaaaaaaaa', 'a|b|c|d|e']) {
      expect(verifySessionToken(secret, bad)).toBeNull();
    }
  });
});
