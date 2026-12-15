import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/app-layout';
import { LoginPage } from '@/features/auth/login-page';
import { RequireAdmin } from '@/features/auth/require-admin';

// Cada pantalla se descarga al visitarla: el primer render (login y layout) no carga tablas ni formularios.
export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAdmin />,
    children: [{
      element: <AppLayout />,
      children: [
        { index: true, lazy: async () => ({ Component: (await import('@/features/metrics/metrics-page')).MetricsPage }) },
        { path: 'usuarios', lazy: async () => ({ Component: (await import('@/features/users/users-page')).UsersPage }) },
        { path: 'usuarios/:id', lazy: async () => ({ Component: (await import('@/features/users/users-page')).UserDetailPage }) },
        { path: 'canjes', lazy: async () => ({ Component: (await import('@/features/redemptions/redemptions-page')).RedemptionsPage }) },
        { path: 'puntos', lazy: async () => ({ Component: (await import('@/features/settings/points-page')).PointsPage }) },
        { path: 'zonas', lazy: async () => ({ Component: (await import('@/features/zones/zones-page')).ZonesPage }) },
        { path: 'estaciones', lazy: async () => ({ Component: (await import('@/features/stations/stations-page')).StationsPage }) },
        { path: 'recompensas', lazy: async () => ({ Component: (await import('@/features/rewards/rewards-page')).RewardsPage }) },
        { path: 'auditoria', lazy: async () => ({ Component: (await import('@/features/audit/audit-page')).AuditPage }) },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    }],
  },
];

export const createRouter = () => createBrowserRouter(routes, { basename: '/admin' });
