import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { RouterProvider } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { restoreSession } from '@/lib/api';
import { queryClient } from '@/lib/query';
import { useAuth } from '@/stores/auth';
import { applyTheme, useUi } from '@/stores/ui';
import { createRouter } from './routes';

export function App() {
  const router = useMemo(createRouter, []);
  const theme = useUi((s) => s.theme);
  const status = useAuth((s) => s.status);

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => { void restoreSession(); }, []);
  // Si la sesión se pierde (refresh vencido, logout), se vacía la caché: nada del admin anterior queda en memoria.
  useEffect(() => { if (status === 'anonymous') queryClient.clear(); }, [status]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster richColors position="top-right" />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
