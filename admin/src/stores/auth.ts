import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AdminMe } from '@/types/api';

export type AuthStatus = 'checking' | 'anonymous' | 'authenticated';

interface AuthState {
  status: AuthStatus;
  /** Solo en memoria: se pierde al recargar y se recupera con el refresh token. */
  accessToken: string | null;
  /** Persistido en sessionStorage (se borra al cerrar la pestaña). */
  refreshToken: string | null;
  admin: AdminMe | null;
  setTokens: (access: string, refresh: string) => void;
  setAdmin: (admin: AdminMe) => void;
  setStatus: (status: AuthStatus) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      status: 'checking',
      accessToken: null,
      refreshToken: null,
      admin: null,
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      setAdmin: (admin) => set({ admin, status: 'authenticated' }),
      setStatus: (status) => set({ status }),
      clear: () => set({ accessToken: null, refreshToken: null, admin: null, status: 'anonymous' }),
    }),
    {
      name: 'reciquito-admin-session',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ refreshToken: s.refreshToken }),
    },
  ),
);
