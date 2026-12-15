import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyBlock, PageHeader, QueryBoundary } from '@/components/page';
import { PaginationBar } from '@/components/pagination-bar';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, formatInt } from '@/lib/format';
import { keys } from '@/lib/query';
import type { Page, RedemptionRow, RedemptionStatus } from '@/types/api';

const STATUS_LABEL: Record<RedemptionStatus, string> = { ACTIVE: 'Activo', USED: 'Usado', EXPIRED: 'Caducado' };

export function RedemptionsPage() {
  const [status, setStatus] = useState<RedemptionStatus | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const params = { status: status === 'ALL' ? undefined : status, page, per_page: 20 };
  const query = useQuery({
    queryKey: keys.redemptions(params),
    queryFn: async () => (await api.get<Page<RedemptionRow>>('/admin/redemptions', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Canjes" description="Cupones y QR emitidos a los usuarios. Solo lectura." />
      <Select value={status} onValueChange={(v) => { setStatus(v as RedemptionStatus | 'ALL'); setPage(1); }}>
        <SelectTrigger aria-label="Filtrar por estado" className="w-48"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">Todos los estados</SelectItem>
          {(Object.keys(STATUS_LABEL) as RedemptionStatus[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}
        </SelectContent>
      </Select>
      <QueryBoundary query={query} rows={8}>
        {(data) => data.items.length === 0 ? <EmptyBlock /> : (
          <>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Fecha</TableHead><TableHead>Usuario</TableHead><TableHead>Recompensa</TableHead><TableHead>Estado</TableHead><TableHead className="text-right">PUNTOS</TableHead><TableHead>Vence</TableHead><TableHead>Usado</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{formatDate(r.created_at)}</TableCell>
                    <TableCell><Link className="hover:underline" to={`/usuarios/${r.user_id}`}>{r.user_name}</Link></TableCell>
                    <TableCell>{r.reward_brand} · {r.reward_title}</TableCell>
                    <TableCell><Badge variant={r.status === 'ACTIVE' ? 'default' : 'secondary'}>{STATUS_LABEL[r.status]}</Badge></TableCell>
                    <TableCell className="text-right tabular-nums">{formatInt(r.points_spent)}</TableCell>
                    <TableCell>{formatDate(r.expires_at)}</TableCell>
                    <TableCell>{formatDate(r.used_at)}</TableCell>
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
