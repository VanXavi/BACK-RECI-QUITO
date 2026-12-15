import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyBlock, PageHeader, QueryBoundary, Spinner } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { keys } from '@/lib/query';
import { ZONES, type SectorPreview, type SectorRule, type Zone } from '@/types/api';

const ZONE_LABEL: Record<Zone, string> = { NORTE: 'Norte', CENTRO: 'Centro', SUR: 'Sur', VALLES: 'Valles' };

function useRules() {
  return useQuery({ queryKey: keys.rules, queryFn: async () => (await api.get<SectorRule[]>('/admin/sector-rules')).data });
}

function useRuleMutations() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: keys.rules }); void qc.invalidateQueries({ queryKey: ['audit'] }); };
  const onError = (e: unknown) => toast.error(errorMessage(e));
  return {
    create: useMutation({
      mutationFn: async (v: { zone: Zone; keyword: string }) => (await api.post<SectorRule>('/admin/sector-rules', v)).data,
      onSuccess: () => { done(); toast.success('Regla creada'); }, onError,
    }),
    update: useMutation({
      mutationFn: async ({ id, ...patch }: { id: number } & Partial<Pick<SectorRule, 'zone' | 'keyword' | 'position' | 'enabled'>>) =>
        (await api.patch<SectorRule>(`/admin/sector-rules/${id}`, patch)).data,
      onSuccess: done, onError,
    }),
    remove: useMutation({
      mutationFn: async (id: number) => { await api.delete(`/admin/sector-rules/${id}`); },
      onSuccess: () => { done(); toast.success('Regla borrada'); }, onError,
    }),
  };
}

function Preview() {
  const [sector, setSector] = useState('');
  const preview = useMutation({
    mutationFn: async (s: string) => (await api.post<SectorPreview>('/admin/sector-rules/preview', { sector: s })).data,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Probar un sector</CardTitle>
        <CardDescription>Escribe el sector de un usuario y mira a qué zona caería con las reglas actuales.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (sector.trim()) preview.mutate(sector); }}>
          <Input aria-label="Sector a probar" placeholder="Ej.: Cumbayá · Quito" value={sector} maxLength={200} onChange={(e) => setSector(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!sector.trim() || preview.isPending}>Probar</Button>
        </form>
        {preview.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(preview.error)}</p>}
        {preview.data && (
          <p className="text-sm" data-testid="preview-result">
            <strong>{preview.data.sector}</strong> → <Badge>{ZONE_LABEL[preview.data.zone]}</Badge>{' '}
            <span className="text-muted-foreground">
              {preview.data.rule ? `por la palabra clave «${preview.data.rule.keyword}»` : 'sin coincidencia: se usa Centro por defecto'}
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function NewRule() {
  const { create } = useRuleMutations();
  const [zone, setZone] = useState<Zone>('NORTE');
  const [keyword, setKeyword] = useState('');
  return (
    <Card>
      <CardHeader>
        <CardTitle>Nueva palabra clave</CardTitle>
        <CardDescription>Se compara sin acentos ni mayúsculas al inicio de cada palabra del sector. Las reglas nuevas quedan al final de la prioridad.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => { e.preventDefault(); create.mutate({ zone, keyword }, { onSuccess: () => setKeyword('') }); }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="new-keyword">Palabra clave</Label>
            <Input id="new-keyword" value={keyword} minLength={2} maxLength={80} onChange={(e) => setKeyword(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-zone">Zona</Label>
            <Select value={zone} onValueChange={(v) => setZone(v as Zone)}>
              <SelectTrigger id="new-zone" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>{ZONES.map((z) => <SelectItem key={z} value={z}>{ZONE_LABEL[z]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={keyword.trim().length < 2 || create.isPending}>{create.isPending && <Spinner />} Añadir</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function RulesTable({ rules }: { rules: SectorRule[] }) {
  const { update, remove } = useRuleMutations();
  const [filter, setFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState<Zone | 'ALL'>('ALL');
  const [toDelete, setToDelete] = useState<SectorRule | null>(null);

  const ordered = useMemo(() => [...rules].sort((a, b) => a.position - b.position || a.id - b.id), [rules]);
  const visible = ordered.filter((r) => (zoneFilter === 'ALL' || r.zone === zoneFilter) && r.keyword.includes(filter.trim().toLowerCase()));

  // Mover = intercambiar la posición con la regla vecina (la prioridad es el orden global).
  const move = async (rule: SectorRule, dir: -1 | 1) => {
    const i = ordered.findIndex((r) => r.id === rule.id);
    const other = ordered[i + dir];
    if (!other) return;
    await update.mutateAsync({ id: rule.id, position: other.position });
    await update.mutateAsync({ id: other.id, position: rule.position });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reglas ({rules.length})</CardTitle>
        <CardDescription>Gana la primera regla habilitada de arriba abajo. Sin coincidencia, el sector cae en Centro.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Filtrar por palabra clave" className="max-w-xs" placeholder="Filtrar palabra clave…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <Select value={zoneFilter} onValueChange={(v) => setZoneFilter(v as Zone | 'ALL')}>
            <SelectTrigger aria-label="Filtrar por zona" className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas las zonas</SelectItem>
              {ZONES.map((z) => <SelectItem key={z} value={z}>{ZONE_LABEL[z]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {visible.length === 0 ? <EmptyBlock /> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Orden</TableHead><TableHead>Palabra clave</TableHead><TableHead className="w-40">Zona</TableHead>
                <TableHead className="w-24">Activa</TableHead><TableHead className="w-16"><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((rule) => (
                <TableRow key={rule.id} className={rule.enabled ? undefined : 'opacity-60'}>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label={`Subir ${rule.keyword}`} disabled={update.isPending || ordered[0]?.id === rule.id} onClick={() => void move(rule, -1)}><ArrowUp className="size-4" /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Bajar ${rule.keyword}`} disabled={update.isPending || ordered.at(-1)?.id === rule.id} onClick={() => void move(rule, 1)}><ArrowDown className="size-4" /></Button>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{rule.keyword}</TableCell>
                  <TableCell>
                    <Select value={rule.zone} onValueChange={(v) => update.mutate({ id: rule.id, zone: v as Zone })}>
                      <SelectTrigger aria-label={`Zona de ${rule.keyword}`} size="sm" className="w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>{ZONES.map((z) => <SelectItem key={z} value={z}>{ZONE_LABEL[z]}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell><Switch aria-label={`Activar ${rule.keyword}`} checked={rule.enabled} onCheckedChange={(enabled) => update.mutate({ id: rule.id, enabled })} /></TableCell>
                  <TableCell><Button size="icon" variant="ghost" aria-label={`Borrar ${rule.keyword}`} onClick={() => setToDelete(rule)}><Trash2 className="size-4 text-destructive" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="¿Borrar la regla?"
        destructive
        confirmLabel="Borrar"
        description={<p>Los sectores que dependían de «{toDelete?.keyword}» pasarán a la siguiente coincidencia o a Centro.</p>}
        onConfirm={() => { if (toDelete) remove.mutate(toDelete.id); setToDelete(null); }}
      />
    </Card>
  );
}

export function ZonesPage() {
  const query = useRules();
  return (
    <>
      <PageHeader title="Zonas y sectores" description="Asignan el sector de cada usuario (texto libre) a una zona de Quito. La zona decide qué clima se consulta y, por tanto, si hay bono por lluvia." />
      <div className="grid gap-4 lg:grid-cols-2"><Preview /><NewRule /></div>
      <QueryBoundary query={query} rows={8}>{(rules) => <RulesTable rules={rules} />}</QueryBoundary>
    </>
  );
}
