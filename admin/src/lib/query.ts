import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Un 4xx no mejora reintentando; un fallo de red o un 5xx sí merece un reintento.
      retry: (failures, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failures < 2,
    },
  },
});

/** Fábrica de claves: una sola fuente de verdad para invalidar tras una mutación. */
export const keys = {
  metrics: ['metrics'] as const,
  points: ['settings', 'points'] as const,
  rules: ['sector-rules'] as const,
  stations: ['stations'] as const,
  rewards: ['rewards'] as const,
  users: (params: object) => ['users', params] as const,
  user: (id: number) => ['users', 'detail', id] as const,
  redemptions: (params: object) => ['redemptions', params] as const,
  audit: (params: object) => ['audit', params] as const,
};
