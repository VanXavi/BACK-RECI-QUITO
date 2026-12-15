import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader, QueryBoundary } from '@/components/page';
import { api } from '@/lib/api';
import { formatDecimal, formatInt } from '@/lib/format';
import { keys } from '@/lib/query';
import type { Metrics } from '@/types/api';

export function useMetrics() {
  return useQuery({ queryKey: keys.metrics, queryFn: async () => (await api.get<Metrics>('/admin/metrics')).data });
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint && <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>}
    </Card>
  );
}

export function MetricsPage() {
  const query = useMetrics();
  return (
    <>
      <PageHeader title="Resumen" description="Estado general de la operación." />
      <QueryBoundary query={query} rows={4}>
        {(m) => (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Usuarios" value={formatInt(m.users)} hint={`${m.admins} administradores`} />
            <Stat label="Entregas" value={formatInt(m.deliveries)} hint={`${formatInt(m.deliveries_with_rain_bonus)} con bono por lluvia`} />
            <Stat label="Kg recuperados" value={formatDecimal(m.total_kg_recovered)} hint={`${formatInt(m.containers_diverted)} envases desviados`} />
            <Stat label="Estaciones en línea" value={`${m.stations.online} / ${m.stations.total}`} />
            <Stat label="PUNTOS emitidos" value={formatInt(m.points_issued)} />
            <Stat label="PUNTOS canjeados" value={formatInt(m.points_spent)} />
            <Stat label="Canjes activos" value={formatInt(m.redemptions_by_status.active)} hint={`${m.redemptions_by_status.used} usados · ${m.redemptions_by_status.expired} caducados`} />
          </div>
        )}
      </QueryBoundary>
    </>
  );
}
