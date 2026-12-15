import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyBlock, PageHeader, QueryBoundary } from '@/components/page';
import { PaginationBar } from '@/components/pagination-bar';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { keys } from '@/lib/query';
import type { AuditEntry, Page } from '@/types/api';

const ENTITY_LABEL: Record<string, string> = {
  points_settings: 'Parámetros de PUNTOS', sector_rule: 'Regla de zona', station: 'Estación', reward: 'Recompensa',
};
const ACTION_LABEL = { create: 'Creó', update: 'Modificó', delete: 'Borró' } as const;

/** Valores que cambiaron entre `before` y `after`, o el objeto completo cuando solo hay uno de los dos. */
export function describeChange(entry: Pick<AuditEntry, 'before' | 'after'>): string {
  const before = entry.before as Record<string, unknown> | null;
  const after = entry.after as Record<string, unknown> | null;
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    const changed = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    return changed.length === 0 ? 'Sin cambios de valores' : changed.map((k) => `${k}: ${JSON.stringify(before[k])} → ${JSON.stringify(after[k])}`).join('\n');
  }
  return JSON.stringify(after ?? before ?? {}, null, 1);
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const params = { page, per_page: 20 };
  const query = useQuery({
    queryKey: keys.audit(params),
    queryFn: async () => (await api.get<Page<AuditEntry>>('/admin/audit-log', { params })).data,
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Auditoría" description="Registro de los cambios hechos desde el panel: quién, cuándo y qué valores cambiaron." />
      <QueryBoundary query={query} rows={8}>
        {(data) => data.items.length === 0 ? <EmptyBlock>Aún no hay cambios registrados</EmptyBlock> : (
          <>
            <Table>
              <TableHeader><TableRow><TableHead className="w-44">Fecha</TableHead><TableHead>Administrador</TableHead><TableHead>Acción</TableHead><TableHead>Detalle</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.items.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="align-top">{formatDate(e.created_at)}</TableCell>
                    <TableCell className="align-top">{e.admin_name}</TableCell>
                    <TableCell className="align-top"><Badge variant="secondary">{ACTION_LABEL[e.action]}</Badge> {ENTITY_LABEL[e.entity] ?? e.entity}{e.entity_id ? ` #${e.entity_id}` : ''}</TableCell>
                    <TableCell><pre className="max-w-xl whitespace-pre-wrap break-words font-mono text-xs text-muted-foreground">{describeChange(e)}</pre></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PaginationBar pagination={data.pagination} onPage={setPage} />
          </>
        )}
      </QueryBoundary>
    </>
  );
}
