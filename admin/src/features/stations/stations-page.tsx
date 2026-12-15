import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field } from '@/components/field';
import { EmptyBlock, PageHeader, QueryBoundary, Spinner } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { applyServerErrors } from '@/lib/forms';
import { keys } from '@/lib/query';
import { MATERIALS, ZONES, type Station, type StationStatus } from '@/types/api';

const STATUS_LABEL: Record<StationStatus, string> = { ONLINE: 'En línea', MAINTENANCE: 'Mantenimiento', FULL: 'Llena' };
const STATUS_VARIANT: Record<StationStatus, 'default' | 'secondary' | 'destructive'> = { ONLINE: 'default', MAINTENANCE: 'secondary', FULL: 'destructive' };

export const stationSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,50}$/, 'Código: 2-50 letras, números, «-» o «_»'),
  name: z.string().trim().min(2, 'Nombre: mínimo 2 caracteres').max(160),
  zone: z.enum(['NORTE', 'CENTRO', 'SUR', 'VALLES']),
  address: z.string().trim().min(2, 'Dirección: mínimo 2 caracteres').max(500),
  latitude: z.number({ error: 'Latitud: ingresa un número' }).min(-90, 'Latitud entre -90 y 90').max(90, 'Latitud entre -90 y 90'),
  longitude: z.number({ error: 'Longitud: ingresa un número' }).min(-180, 'Longitud entre -180 y 180').max(180, 'Longitud entre -180 y 180'),
  status: z.enum(['ONLINE', 'MAINTENANCE', 'FULL']),
  fill_percentage: z.number({ error: 'Llenado: ingresa un número' }).int('Llenado: entero').min(0, 'Llenado entre 0 y 100').max(100, 'Llenado entre 0 y 100'),
  accepted_materials: z.array(z.enum(['PET', 'ALUMINUM', 'CARDBOARD'])).min(1, 'Elige al menos un material'),
  schedule: z.string().trim().max(120),
});
export type StationValues = z.infer<typeof stationSchema>;

const EMPTY: StationValues = {
  code: '', name: '', zone: 'NORTE', address: '', latitude: -0.18, longitude: -78.48, status: 'ONLINE',
  fill_percentage: 0, accepted_materials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '',
};

function useStations() {
  return useQuery({ queryKey: keys.stations, queryFn: async () => (await api.get<Station[]>('/admin/stations')).data });
}

function StationSheet({ station, open, onClose }: { station: Station | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const editing = station !== null;
  const form = useForm<StationValues>({ resolver: zodResolver(stationSchema), defaultValues: EMPTY });
  useEffect(() => {
    if (open) form.reset(station ? { ...station, schedule: station.schedule ?? '' } : EMPTY);
  }, [open, station, form]);

  const save = useMutation({
    mutationFn: async (v: StationValues) => {
      const { code, ...rest } = v;
      const body = { ...rest, schedule: v.schedule.trim() || null };
      return editing
        ? (await api.patch<Station>(`/admin/stations/${station.id}`, body)).data
        : (await api.post<Station>('/admin/stations', { code, ...body })).data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.stations });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      toast.success(editing ? 'Estación actualizada' : 'Estación creada');
      onClose();
    },
    onError: (error) => {
      const rest = applyServerErrors(form, error);
      // 409 (código repetido) no es un 422: se muestra bajo el campo código.
      if (/code already exists/i.test(errorMessage(error))) form.setError('code', { message: 'Ya existe una estación con ese código' });
      else toast.error(rest.join(' · ') || errorMessage(error));
    },
  });

  const e = form.formState.errors;
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{editing ? `Editar ${station.code}` : 'Nueva estación'}</SheetTitle>
          <SheetDescription>{editing ? 'El código no se puede cambiar: va dentro de los QR de sesión.' : 'El código es único y definitivo.'}</SheetDescription>
        </SheetHeader>
        <form className="space-y-4 px-4" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))} id="station-form">
          <Field id="st-code" label="Código" error={e.code?.message}><Input id="st-code" disabled={editing} {...form.register('code')} /></Field>
          <Field id="st-name" label="Nombre" error={e.name?.message}><Input id="st-name" {...form.register('name')} /></Field>
          <Field id="st-address" label="Dirección" error={e.address?.message}><Input id="st-address" {...form.register('address')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="st-lat" label="Latitud" error={e.latitude?.message}><Input id="st-lat" type="number" step="any" {...form.register('latitude', { valueAsNumber: true })} /></Field>
            <Field id="st-lng" label="Longitud" error={e.longitude?.message}><Input id="st-lng" type="number" step="any" {...form.register('longitude', { valueAsNumber: true })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field id="st-zone" label="Zona">
              <Controller control={form.control} name="zone" render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}><SelectTrigger id="st-zone" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{ZONES.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent></Select>
              )} />
            </Field>
            <Field id="st-status" label="Estado">
              <Controller control={form.control} name="status" render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}><SelectTrigger id="st-status" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(STATUS_LABEL) as StationStatus[]).map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent></Select>
              )} />
            </Field>
          </div>
          <Field id="st-fill" label="Llenado (%)" error={e.fill_percentage?.message}><Input id="st-fill" type="number" min={0} max={100} {...form.register('fill_percentage', { valueAsNumber: true })} /></Field>
          <Field id="st-schedule" label="Horario" hint="Ej.: 06:00-22:00" error={e.schedule?.message}><Input id="st-schedule" {...form.register('schedule')} /></Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Materiales aceptados</legend>
            <Controller control={form.control} name="accepted_materials" render={({ field }) => (
              <div className="flex flex-wrap gap-4">
                {MATERIALS.map((m) => (
                  <Label key={m} className="flex items-center gap-2 font-normal">
                    <Checkbox
                      checked={field.value.includes(m)}
                      onCheckedChange={(c) => field.onChange(c ? [...field.value, m] : field.value.filter((x) => x !== m))}
                    />
                    {m}
                  </Label>
                ))}
              </div>
            )} />
            {e.accepted_materials && <p role="alert" className="text-sm text-destructive">{e.accepted_materials.message}</p>}
          </fieldset>
        </form>
        <SheetFooter>
          <Button type="submit" form="station-form" disabled={save.isPending}>{save.isPending && <Spinner />} {editing ? 'Guardar cambios' : 'Crear estación'}</Button>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function StationsPage() {
  const query = useStations();
  const [editing, setEditing] = useState<Station | null>(null);
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const edit = (s: Station | null) => { setEditing(s); setOpen(true); };

  return (
    <>
      <PageHeader
        title="Estaciones"
        description="Puntos Verdes donde se reciclan los envases. Una estación fuera de línea o llena deja de aceptar entregas."
        actions={<Button onClick={() => edit(null)}><Plus className="size-4" /> Nueva estación</Button>}
      />
      <div className="flex flex-wrap gap-2">
        <Input aria-label="Buscar estación" className="max-w-xs" placeholder="Buscar por código o nombre…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={zone} onValueChange={setZone}>
          <SelectTrigger aria-label="Filtrar por zona" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="ALL">Todas las zonas</SelectItem>{ZONES.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <QueryBoundary query={query} rows={8}>
        {(stations) => {
          const term = search.trim().toLowerCase();
          const rows = stations.filter((s) => (zone === 'ALL' || s.zone === zone) && (!term || `${s.code} ${s.name}`.toLowerCase().includes(term)));
          return rows.length === 0 ? <EmptyBlock /> : (
            <Table>
              <TableHeader>
                <TableRow><TableHead>Código</TableHead><TableHead>Nombre</TableHead><TableHead>Zona</TableHead><TableHead>Estado</TableHead><TableHead>Llenado</TableHead><TableHead>Materiales</TableHead><TableHead className="w-12"><span className="sr-only">Editar</span></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.code}</TableCell>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.zone}</TableCell>
                    <TableCell><Badge variant={STATUS_VARIANT[s.status]}>{STATUS_LABEL[s.status]}</Badge></TableCell>
                    <TableCell className="tabular-nums">{s.fill_percentage}%</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.accepted_materials.join(', ')}</TableCell>
                    <TableCell><Button size="icon" variant="ghost" aria-label={`Editar ${s.code}`} onClick={() => edit(s)}><Pencil className="size-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          );
        }}
      </QueryBoundary>
      <StationSheet station={editing} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
