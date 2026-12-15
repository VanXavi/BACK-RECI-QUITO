import { http } from 'msw';
import { api, login, logout, restoreSession } from '@/lib/api';
import { ApiError, NotAdminError } from '@/lib/errors';
import { server } from '@/test/server';
import { fail, ok } from '@/test/utils';
import { useAuth } from '@/stores/auth';

const URL = '*/api/v1';
const session = { access_token: 'acc-1', refresh_token: 'ref-1', token_type: 'Bearer', expires_in: 900, user: { id: 1, name: 'admin', email: 'admin@app.com', sector: null, points_balance: 0, is_admin: true } };
const me = { id: 1, name: 'admin', email: 'admin@app.com', is_admin: true };

describe('api client', () => {
  it('unwraps { success, data } and sends the Bearer token', async () => {
    useAuth.setState({ accessToken: 'tok', refreshToken: 'r' });
    let auth: string | null = null;
    server.use(http.get(`${URL}/admin/metrics`, ({ request }) => { auth = request.headers.get('authorization'); return ok({ users: 3 }); }));
    expect((await api.get('/admin/metrics')).data).toEqual({ users: 3 });
    expect(auth).toBe('Bearer tok');
  });

  it('turns an error body into ApiError with every message', async () => {
    server.use(http.put(`${URL}/admin/settings/points`, () => fail(422, ['rain_bonus_multiplier: too big', 'redemption_ttl_days: too small'])));
    const error = await api.put('/admin/settings/points', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, messages: ['rain_bonus_multiplier: too big', 'redemption_ttl_days: too small'] });
  });

  it('401 → refreshes once, stores the rotated tokens and retries the request', async () => {
    useAuth.setState({ accessToken: 'old', refreshToken: 'ref-old', status: 'authenticated' });
    const seen: (string | null)[] = [];
    server.use(
      http.get(`${URL}/admin/metrics`, ({ request }) => {
        seen.push(request.headers.get('authorization'));
        return request.headers.get('authorization') === 'Bearer new' ? ok({ users: 1 }) : fail(401, 'Unauthorized');
      }),
      http.post(`${URL}/auth/refresh`, () => ok({ access_token: 'new', refresh_token: 'ref-new', token_type: 'Bearer', expires_in: 900 })),
    );
    expect((await api.get('/admin/metrics')).data).toEqual({ users: 1 });
    expect(seen).toEqual(['Bearer old', 'Bearer new']);
    expect(useAuth.getState()).toMatchObject({ accessToken: 'new', refreshToken: 'ref-new' });
  });

  it('several simultaneous 401s share a single refresh call', async () => {
    useAuth.setState({ accessToken: 'old', refreshToken: 'ref-old', status: 'authenticated' });
    let refreshCalls = 0;
    server.use(
      http.get(`${URL}/admin/*`, ({ request }) => (request.headers.get('authorization') === 'Bearer new' ? ok({ fine: true }) : fail(401, 'Unauthorized'))),
      http.post(`${URL}/auth/refresh`, async () => {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 30));
        return ok({ access_token: 'new', refresh_token: 'ref-new', token_type: 'Bearer', expires_in: 900 });
      }),
    );
    const results = await Promise.all([api.get('/admin/metrics'), api.get('/admin/users'), api.get('/admin/stations')]);
    expect(results.map((r) => r.data)).toEqual([{ fine: true }, { fine: true }, { fine: true }]);
    expect(refreshCalls).toBe(1);
  });

  it('a failed refresh signs the admin out and rejects', async () => {
    useAuth.setState({ accessToken: 'old', refreshToken: 'ref-old', status: 'authenticated' });
    server.use(
      http.get(`${URL}/admin/metrics`, () => fail(401, 'Unauthorized')),
      http.post(`${URL}/auth/refresh`, () => fail(401, 'Invalid refresh token')),
    );
    await expect(api.get('/admin/metrics')).rejects.toMatchObject({ status: 401 });
    expect(useAuth.getState()).toMatchObject({ status: 'anonymous', accessToken: null, refreshToken: null });
  });

  it('a request is retried at most once', async () => {
    useAuth.setState({ accessToken: 'old', refreshToken: 'ref-old', status: 'authenticated' });
    let calls = 0;
    server.use(
      http.get(`${URL}/admin/metrics`, () => { calls++; return fail(401, 'Unauthorized'); }),
      http.post(`${URL}/auth/refresh`, () => ok({ access_token: 'new', refresh_token: 'ref-new', token_type: 'Bearer', expires_in: 900 })),
    );
    await expect(api.get('/admin/metrics')).rejects.toMatchObject({ status: 401 });
    expect(calls).toBe(2);
  });

  it('network failures become a readable ApiError', async () => {
    server.use(http.get(`${URL}/admin/metrics`, () => Response.error()));
    await expect(api.get('/admin/metrics')).rejects.toMatchObject({ status: 0, messages: ['No se pudo conectar con el servidor'] });
  });
});

describe('login / session', () => {
  it('login stores tokens, checks /admin/me and marks the session as authenticated', async () => {
    server.use(http.post(`${URL}/auth/login`, () => ok(session)), http.get(`${URL}/admin/me`, () => ok(me)));
    await login('admin@app.com', 'Password12345!');
    expect(useAuth.getState()).toMatchObject({ status: 'authenticated', accessToken: 'acc-1', refreshToken: 'ref-1', admin: me });
  });

  it('a regular user (403 on /admin/me) is rejected, signed out server-side and left anonymous', async () => {
    let loggedOut = false;
    server.use(
      http.post(`${URL}/auth/login`, () => ok(session)),
      http.get(`${URL}/admin/me`, () => fail(403, 'Administrator access required')),
      http.post(`${URL}/auth/logout`, () => { loggedOut = true; return new Response(null, { status: 204 }); }),
    );
    await expect(login('ana@mail.com', 'secret123')).rejects.toBeInstanceOf(NotAdminError);
    expect(loggedOut).toBe(true);
    expect(useAuth.getState()).toMatchObject({ status: 'anonymous', accessToken: null, refreshToken: null });
  });

  it('wrong credentials surface the API message and keep the session empty', async () => {
    server.use(http.post(`${URL}/auth/login`, () => fail(401, 'Invalid email or password')));
    await expect(login('a@b.co', 'x')).rejects.toMatchObject({ status: 401, messages: ['Invalid email or password'] });
    expect(useAuth.getState().accessToken).toBeNull();
  });

  it('restoreSession without a stored refresh token leaves the admin anonymous', async () => {
    await restoreSession();
    expect(useAuth.getState().status).toBe('anonymous');
  });

  it('restoreSession with a valid refresh token authenticates', async () => {
    useAuth.setState({ refreshToken: 'ref-1' });
    server.use(
      http.post(`${URL}/auth/refresh`, () => ok({ access_token: 'acc-2', refresh_token: 'ref-2', token_type: 'Bearer', expires_in: 900 })),
      http.get(`${URL}/admin/me`, () => ok(me)),
    );
    await restoreSession();
    expect(useAuth.getState()).toMatchObject({ status: 'authenticated', accessToken: 'acc-2', refreshToken: 'ref-2' });
  });

  it('restoreSession with a dead refresh token goes anonymous', async () => {
    useAuth.setState({ refreshToken: 'dead' });
    server.use(http.post(`${URL}/auth/refresh`, () => fail(401, 'Invalid refresh token')));
    await restoreSession();
    expect(useAuth.getState()).toMatchObject({ status: 'anonymous', refreshToken: null });
  });

  it('logout calls the API and always clears the session, even if the API is down', async () => {
    useAuth.setState({ accessToken: 'a', refreshToken: 'r', status: 'authenticated' });
    server.use(http.post(`${URL}/auth/logout`, () => Response.error()));
    await logout();
    expect(useAuth.getState()).toMatchObject({ status: 'anonymous', accessToken: null, refreshToken: null });
  });

  it('only the refresh token is persisted (in sessionStorage), never the access token', () => {
    useAuth.getState().setTokens('secret-access', 'the-refresh');
    const stored = JSON.parse(sessionStorage.getItem('reciquito-admin-session') ?? '{}') as { state: Record<string, unknown> };
    expect(stored.state).toEqual({ refreshToken: 'the-refresh' });
    expect(localStorage.getItem('reciquito-admin-session')).toBeNull();
  });
});
