import { Activity, BarChart3, Coins, Gift, History, LogOut, MapPin, Moon, Receipt, Sun, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from '@/components/ui/sidebar';
import { logout } from '@/lib/api';
import { useAuth } from '@/stores/auth';
import { useUi } from '@/stores/ui';

const GROUPS = [
  { label: 'Operación', items: [
    { to: '/', label: 'Resumen', icon: BarChart3, end: true },
    { to: '/usuarios', label: 'Usuarios', icon: Users },
    { to: '/canjes', label: 'Canjes', icon: Receipt },
  ] },
  { label: 'Configuración', items: [
    { to: '/puntos', label: 'Parámetros de PUNTOS', icon: Coins },
    { to: '/zonas', label: 'Zonas y sectores', icon: MapPin },
    { to: '/estaciones', label: 'Estaciones', icon: Activity },
    { to: '/recompensas', label: 'Recompensas', icon: Gift },
  ] },
  { label: 'Control', items: [{ to: '/auditoria', label: 'Auditoría', icon: History }] },
];

export function AppLayout() {
  const admin = useAuth((s) => s.admin);
  const { theme, toggleTheme } = useUi();
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="px-4 py-3">
          <p className="text-base font-semibold">RECI-QUITO</p>
          <p className="text-xs text-muted-foreground">Panel de administración</p>
        </SidebarHeader>
        <SidebarContent>
          {GROUPS.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.to}>
                      <NavLink to={item.to} end={item.end}>
                        {({ isActive }) => (
                          <SidebarMenuButton asChild isActive={isActive}>
                            <span><item.icon /><span>{item.label}</span></span>
                          </SidebarMenuButton>
                        )}
                      </NavLink>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <SidebarFooter className="gap-2 p-3">
          <p className="truncate text-xs text-muted-foreground" title={admin?.email}>{admin?.name}</p>
          <Button variant="outline" size="sm" onClick={() => void logout()}><LogOut className="size-4" /> Cerrar sesión</Button>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-12 items-center justify-between border-b px-4">
          <SidebarTrigger aria-label="Mostrar u ocultar menú" />
          <Button variant="ghost" size="icon" aria-label={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'} onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </header>
        <main className="flex-1 space-y-6 p-4 md:p-6"><Outlet /></main>
      </SidebarInset>
    </SidebarProvider>
  );
}
