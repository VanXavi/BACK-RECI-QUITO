import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';

interface UiState { theme: Theme; toggleTheme: () => void }

const initial = (): Theme => (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({ theme: initial(), toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }) }),
    { name: 'reciquito-admin-ui' },
  ),
);

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
