import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { HttpResponse } from 'msw';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { useAuth } from '@/stores/auth';

/** Respuesta con el envelope `{ success, data }` de la API. */
export const ok = <T,>(data: T, status = 200) => HttpResponse.json({ success: true, data }, { status });
export const fail = (statusCode: number, message: string | string[]) =>
  HttpResponse.json({ success: false, statusCode, error: 'Error', message, path: '/x', timestamp: new Date().toISOString() }, { status: statusCode });

export function signInAsAdmin() {
  useAuth.setState({
    status: 'authenticated', accessToken: 'access-1', refreshToken: 'refresh-1',
    admin: { id: 1, name: 'admin', email: 'admin@app.com', is_admin: true },
  });
}

/** Renderiza una pantalla dentro de un router en memoria y un QueryClient limpio, sin reintentos. */
export function renderPage(ui: ReactElement, { path = '/', route = '/' }: { path?: string; route?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={<p>otra ruta</p>} />
          </Routes>
        </MemoryRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}
