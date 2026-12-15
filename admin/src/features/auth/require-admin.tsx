import { Navigate, Outlet, useLocation } from 'react-router';
import { LoadingBlock } from '@/components/page';
import { useAuth } from '@/stores/auth';

/** Deja pasar solo con sesión de administrador verificada; mientras se recupera la sesión muestra un cargando. */
export function RequireAdmin() {
  const status = useAuth((s) => s.status);
  const location = useLocation();
  if (status === 'checking') return <div className="p-8"><LoadingBlock rows={3} /></div>;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
