import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuth } from '@/stores/auth';
import type { AdminMe, Session, Tokens } from '@/types/api';
import { NotAdminError, toApiError } from './errors';

const BASE_URL = '/api/v1';

/** Instancia con sesión: añade el Bearer, refresca el token una sola vez en vuelo y desenvuelve `{ success, data }`. */
export const api = axios.create({ baseURL: BASE_URL, headers: { 'Content-Type': 'application/json' } });
/** Sin interceptores: para login/refresh/logout, que no deben entrar en el ciclo de refresco. */
const bare = axios.create({ baseURL: BASE_URL, headers: { 'Content-Type': 'application/json' } });

const unwrap = <T>(body: { success: boolean; data: T } | undefined): T => (body as { data: T }).data;

let refreshing: Promise<string | null> | null = null;

/** Pide un access token nuevo con el refresh token. Varias 401 simultáneas comparten una sola llamada. */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    const { refreshToken, setTokens } = useAuth.getState();
    if (!refreshToken) return null;
    try {
      const res = await bare.post('/auth/refresh', { refresh_token: refreshToken });
      const tokens = unwrap<Tokens>(res.data);
      setTokens(tokens.access_token, tokens.refresh_token);
      return tokens.access_token;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

api.interceptors.request.use((config) => {
  const token = useAuth.getState().accessToken;
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

type Retriable = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(
  (response) => {
    const body = response.data as { success?: boolean; data?: unknown } | undefined;
    if (body && typeof body === 'object' && body.success === true && 'data' in body) response.data = body.data;
    return response;
  },
  async (error: AxiosError) => {
    const original = error.config as Retriable | undefined;
    if (error.response?.status === 401 && original && !original._retried) {
      original._retried = true;
      const token = await refreshAccessToken();
      if (token) {
        original.headers.set('Authorization', `Bearer ${token}`);
        return api.request(original);
      }
      useAuth.getState().clear();
    }
    throw toApiError(error);
  },
);

/** Inicia sesión y exige rol de administrador: con una cuenta normal cierra la sesión recién abierta y falla. */
export async function login(email: string, password: string): Promise<AdminMe> {
  let session: Session;
  try {
    session = unwrap<Session>((await bare.post('/auth/login', { email, password })).data);
  } catch (error) {
    throw toApiError(error);
  }
  const { setTokens, setAdmin, clear } = useAuth.getState();
  setTokens(session.access_token, session.refresh_token);
  try {
    const me = (await api.get<AdminMe>('/admin/me')).data;
    setAdmin(me);
    return me;
  } catch (error) {
    await bare.post('/auth/logout', { refresh_token: session.refresh_token }, { headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => undefined);
    clear();
    if ((error as { status?: number }).status === 403) throw new NotAdminError();
    throw error;
  }
}

/** Al abrir el panel: con un refresh token guardado intenta recuperar la sesión; si no, queda anónimo. */
export async function restoreSession(): Promise<void> {
  const { refreshToken, setAdmin, clear } = useAuth.getState();
  if (!refreshToken) return clear();
  const token = await refreshAccessToken();
  if (!token) return clear();
  try {
    setAdmin((await api.get<AdminMe>('/admin/me')).data);
  } catch {
    clear();
  }
}

export async function logout(): Promise<void> {
  const { accessToken, refreshToken, clear } = useAuth.getState();
  if (accessToken) {
    await bare.post('/auth/logout', { refresh_token: refreshToken }, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => undefined);
  }
  clear();
}
