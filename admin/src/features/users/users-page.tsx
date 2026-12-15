import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { EmptyBlock, PageHeader, QueryBoundary } from '@/components/page';
import { PaginationBar } from '@/components/pagination-bar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDate, formatDecimal, formatInt } from '@/lib/format';
import { keys } from '@/lib/query';
import type { Page, UserDetail, UserSummary } from '@/types/api';

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function UsersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  useEffect(() => setPage(1), [q]);
  const params = { q: q || undefined, page, per_page: 20 };
  const query = useQuery({
    queryKey: keys.users(params),
    queryFn: async () => (await api.get<Page<UserSummary>>('/admin/users', { params })).data,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Usuarios" description="Cuentas registradas. Solo lectura: busca por nombre, correo o sector." />
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input aria-label="Buscar usuarios" className="pl-8" placeholder="Buscar…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <QueryBoundary query={query} rows={8}>
        {(data) => data.items.length === 0 ? <EmptyBlock>Ningún usuario coincide con la búsqueda</EmptyBlock> : (
          <>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Nombre</TableHead><TableHead>Correo</TableHead><TableHead>Sector</TableHead><TableHead className="text-right">PUNTOS</TableHead><TableHead className="text-right">Kg</TableHead><TableHead>Alta</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      <Link className="hover:underline" to={`/usuarios/${u.id}`}>{u.name}</Link>{' '}
                      {u.is_admin && <Badge variant="secondary">admin</Badge>}
                    </TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell className="text-muted-foreground">{u.sector ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInt(u.points_balance)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatDecimal(u.total_kg_recovered)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(u.created_at)}</TableCell>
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

const TX_LABEL = { EARN_DELIVERY: 'Entrega', EARN_RAIN_BONUS: 'Bono por lluvia', SPEND_REDEMPTION: 'Canje' } as const;

export function UserDetailPage() {
  const id = Number(useParams().id);
  const query = useQuery({
    queryKey: keys.user(id),
    queryFn: async () => (await api.get<UserDetail>(`/admin/users/${id}`)).data,
    enabled: Number.isInteger(id) && id > 0,
  });
  return (
    <QueryBoundary query={query} rows={6}>
      {(u) => (
        <>
          <PageHeader title={u.name} description={`${u.email} · ${u.sector ?? 'Sin sector'} · alta ${formatDate(u.created_at)}`} actions={<Link className="text-sm text-muted-foreground hover:underline" to="/usuarios">← Usuarios</Link>} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Card><CardHeader><CardDescription>PUNTOS</CardDescription><CardTitle className="text-3xl tabular-nums">{formatInt(u.points_balance)}</CardTitle></CardHeader></Card>
            <Card><CardHeader><CardDescription>Kg recuperados</CardDescription><CardTitle className="text-3xl tabular-nums">{formatDecimal(u.total_kg_recovered)}</CardTitle></CardHeader></Card>
            <Card><CardHeader><CardDescription>Envases desviados</CardDescription><CardTitle className="text-3xl tabular-nums">{formatInt(u.total_containers_diverted)}</CardTitle></CardHeader></Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Últimas entregas</CardTitle></CardHeader>
            <CardContent>
              {u.recent_deliveries.length === 0 ? <EmptyBlock>Sin entregas</EmptyBlock> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Estación</TableHead><TableHead className="text-right">Kg</TableHead><TableHead className="text-right">Envases</TableHead><TableHead className="text-right">PUNTOS</TableHead></TableRow></TableHeader>
                  <TableBody>{u.recent_deliveries.map((d) => (
                    <TableRow key={d.id}><TableCell>{formatDate(d.created_at)}</TableCell><TableCell>{d.station}</TableCell><TableCell className="text-right tabular-nums">{formatDecimal(d.total_weight_kg)}</TableCell><TableCell className="text-right tabular-nums">{formatInt(d.containers_diverted)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatInt(d.points_earned)} {d.rain_bonus_applied && <Badge variant="secondary">lluvia</Badge>}</TableCell></TableRow>
                  ))}</TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Últimos canjes</CardTitle></CardHeader>
            <CardContent>
              {u.recent_redemptions.length === 0 ? <EmptyBlock>Sin canjes</EmptyBlock> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Recompensa</TableHead><TableHead>Estado</TableHead><TableHead className="text-right">PUNTOS</TableHead><TableHead>Vence</TableHead></TableRow></TableHeader>
                  <TableBody>{u.recent_redemptions.map((r) => (
                    <TableRow key={r.id}><TableCell>{formatDate(r.created_at)}</TableCell><TableCell>{r.brand} · {r.title}</TableCell><TableCell><Badge variant="secondary">{r.status}</Badge></TableCell><TableCell className="text-right tabular-nums">{formatInt(r.points_spent)}</TableCell><TableCell>{formatDate(r.expires_at)}</TableCell></TableRow>
                  ))}</TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Movimientos de PUNTOS</CardTitle><CardDescription>Historial contable inmutable.</CardDescription></CardHeader>
            <CardContent>
              {u.recent_transactions.length === 0 ? <EmptyBlock>Sin movimientos</EmptyBlock> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Monto</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow></TableHeader>
                  <TableBody>{u.recent_transactions.map((t) => (
                    <TableRow key={t.id}><TableCell>{formatDate(t.created_at)}</TableCell><TableCell>{TX_LABEL[t.type]}</TableCell>
                      <TableCell className={`text-right tabular-nums ${t.amount < 0 ? 'text-destructive' : ''}`}>{t.amount > 0 ? '+' : ''}{formatInt(t.amount)}</TableCell><TableCell className="text-right tabular-nums">{formatInt(t.balance_after)}</TableCell></TableRow>
                  ))}</TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </QueryBoundary>
  );
}
