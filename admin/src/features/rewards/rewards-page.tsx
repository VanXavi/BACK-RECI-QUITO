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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { applyServerErrors } from '@/lib/forms';
import { formatInt, formatMoney } from '@/lib/format';
import { keys } from '@/lib/query';
import type { Reward } from '@/types/api';

const optionalNumber = z.preprocess(
  (v) => (v === '' || v === null || v === undefined || Number.isNaN(v) ? null : v),
  z.number({ error: 'Ingresa un número' }).min(0, 'No puede ser negativo').max(100_000).nullable(),
);
const optionalUrl = z.string().trim().max(2000).refine((v) => v === '' || /^https?:\/\//.test(v), 'Debe empezar con http:// o https://');

export const rewardSchema = z.object({
  brand: z.string().trim().min(1, 'Marca obligatoria').max(120),
  title: z.string().trim().min(1, 'Título obligatorio').max(180),
  subtitle: z.string().trim().max(1000),
  category: z.enum(['transporte', 'comida', 'cine']),
  points_cost: z.number({ error: 'Costo: ingresa un número' }).int('Costo: entero').min(1, 'Costo: mínimo 1').max(1_000_000),
  original_price: optionalNumber,
  promo_price: optionalNumber,
  redemption_type: z.enum(['QR_TICKET', 'COUPON_CODE']),
  image_url: optionalUrl,
  logo_url: optionalUrl,
  terms: z.string().trim().max(4000),
  locations: z.string().max(4000),
  is_active: z.boolean(),
});
type RewardValues = z.input<typeof rewardSchema>;
type RewardOutput = z.output<typeof rewardSchema>;

const EMPTY: RewardValues = {
  brand: '', title: '', subtitle: '', category: 'comida', points_cost: 100, original_price: null, promo_price: null,
  redemption_type: 'COUPON_CODE', image_url: '', logo_url: '', terms: '', locations: '', is_active: true,
};

const toForm = (r: Reward): RewardValues => ({
  brand: r.brand, title: r.title, subtitle: r.subtitle ?? '', category: r.category, points_cost: r.points_cost,
  original_price: r.original_price, promo_price: r.promo_price, redemption_type: r.redemption_type,
  image_url: r.image_url ?? '', logo_url: r.logo_url ?? '', terms: r.terms ?? '', locations: r.locations.join('\n'), is_active: r.is_active,
});

const emptyToNull = (s: string) => (s.trim() === '' ? null : s.trim());
export const toPayload = (v: RewardOutput) => ({
  ...v,
  subtitle: emptyToNull(v.subtitle), image_url: emptyToNull(v.image_url), logo_url: emptyToNull(v.logo_url), terms: emptyToNull(v.terms),
  locations: v.locations.split('\n').map((l) => l.trim()).filter(Boolean),
});

function useRewards() {
  return useQuery({ queryKey: keys.rewards, queryFn: async () => (await api.get<Reward[]>('/admin/rewards')).data });
}

function RewardSheet({ reward, open, onClose }: { reward: Reward | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const editing = reward !== null;
  const form = useForm<RewardValues, unknown, RewardOutput>({ resolver: zodResolver(rewardSchema), defaultValues: EMPTY });
  useEffect(() => { if (open) form.reset(reward ? toForm(reward) : EMPTY); }, [open, reward, form]);

  const save = useMutation({
    mutationFn: async (v: RewardOutput) =>
      editing
        ? (await api.patch<Reward>(`/admin/rewards/${reward.id}`, toPayload(v))).data
        : (await api.post<Reward>('/admin/rewards', toPayload(v))).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.rewards });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      toast.success(editing ? 'Recompensa actualizada' : 'Recompensa creada');
      onClose();
    },
    onError: (error) => {
      const rest = applyServerErrors(form as never, error);
      toast.error(rest.join(' · ') || errorMessage(error));
    },
  });

  const e = form.formState.errors;
  const text = (name: keyof RewardValues, id: string, label: string, props: object = {}) => (
    <Field id={id} label={label} error={e[name]?.message as string | undefined}><Input id={id} {...form.register(name as never)} {...props} /></Field>
  );
  const price = (name: 'original_price' | 'promo_price', id: string, label: string) => (
    <Field id={id} label={label} error={e[name]?.message as string | undefined}>
      <Input id={id} type="number" step="0.01" min={0} {...form.register(name, { setValueAs: (v: string) => (v === '' || v == null ? null : Number(v)) })} />
    </Field>
  );

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{editing ? 'Editar recompensa' : 'Nueva recompensa'}</SheetTitle>
          <SheetDescription>Los canjes ya hechos no cambian; el catálogo de la app se actualiza al guardar.</SheetDescription>
        </SheetHeader>
        <form className="space-y-4 px-4" noValidate id="reward-form" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          {text('brand', 'rw-brand', 'Marca')}
          {text('title', 'rw-title', 'Título')}
          <Field id="rw-subtitle" label="Subtítulo" error={e.subtitle?.message}><Textarea id="rw-subtitle" rows={2} {...form.register('subtitle')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="rw-category" label="Categoría">
              <Controller control={form.control} name="category" render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}><SelectTrigger id="rw-category" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="transporte">Transporte</SelectItem><SelectItem value="comida">Comida</SelectItem><SelectItem value="cine">Cine</SelectItem></SelectContent></Select>
              )} />
            </Field>
            <Field id="rw-type" label="Tipo de canje">
              <Controller control={form.control} name="redemption_type" render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}><SelectTrigger id="rw-type" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="QR_TICKET">QR</SelectItem><SelectItem value="COUPON_CODE">Cupón</SelectItem></SelectContent></Select>
              )} />
            </Field>
          </div>
          <Field id="rw-cost" label="Costo en PUNTOS" error={e.points_cost?.message}><Input id="rw-cost" type="number" min={1} {...form.register('points_cost', { valueAsNumber: true })} /></Field>
          <div className="grid grid-cols-2 gap-3">{price('original_price', 'rw-original', 'Precio original (USD)')}{price('promo_price', 'rw-promo', 'Precio promo (USD)')}</div>
          {text('image_url', 'rw-image', 'URL de la imagen', { placeholder: 'https://…' })}
          {text('logo_url', 'rw-logo', 'URL del logo', { placeholder: 'https://…' })}
          <Field id="rw-locations" label="Ubicaciones" hint="Una por línea" error={e.locations?.message}><Textarea id="rw-locations" rows={3} {...form.register('locations')} /></Field>
          <Field id="rw-terms" label="Términos" error={e.terms?.message}><Textarea id="rw-terms" rows={3} {...form.register('terms')} /></Field>
          <Controller control={form.control} name="is_active" render={({ field }) => (
            <Label className="flex items-center gap-2"><Switch checked={field.value} onCheckedChange={field.onChange} /> Visible en el catálogo de la app</Label>
          )} />
        </form>
        <SheetFooter>
          <Button type="submit" form="reward-form" disabled={save.isPending}>{save.isPending && <Spinner />} {editing ? 'Guardar cambios' : 'Crear recompensa'}</Button>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function RewardsPage() {
  const qc = useQueryClient();
  const query = useRewards();
  const [editing, setEditing] = useState<Reward | null>(null);
  const [open, setOpen] = useState(false);
  const toggle = useMutation({
    mutationFn: async (r: Reward) => (await api.patch<Reward>(`/admin/rewards/${r.id}`, { is_active: !r.is_active })).data,
    onSuccess: () => { void qc.invalidateQueries({ queryKey: keys.rewards }); void qc.invalidateQueries({ queryKey: ['audit'] }); },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const edit = (r: Reward | null) => { setEditing(r); setOpen(true); };

  return (
    <>
      <PageHeader
        title="Recompensas"
        description="Catálogo que los usuarios canjean con PUNTOS. Las desactivadas dejan de verse en la app."
        actions={<Button onClick={() => edit(null)}><Plus className="size-4" /> Nueva recompensa</Button>}
      />
      <QueryBoundary query={query} rows={6}>
        {(rewards) => rewards.length === 0 ? <EmptyBlock>Aún no hay recompensas</EmptyBlock> : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Marca</TableHead><TableHead>Título</TableHead><TableHead>Categoría</TableHead><TableHead className="text-right">PUNTOS</TableHead><TableHead className="text-right">Precio</TableHead><TableHead>Activa</TableHead><TableHead className="w-12"><span className="sr-only">Editar</span></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {rewards.map((r) => (
                <TableRow key={r.id} className={r.is_active ? undefined : 'opacity-60'}>
                  <TableCell className="font-medium">{r.brand}</TableCell>
                  <TableCell>{r.title}</TableCell>
                  <TableCell><Badge variant="secondary">{r.category}</Badge></TableCell>
                  <TableCell className="text-right tabular-nums">{formatInt(r.points_cost)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(r.promo_price ?? r.original_price)}</TableCell>
                  <TableCell><Switch aria-label={`Activar ${r.title}`} checked={r.is_active} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(r)} /></TableCell>
                  <TableCell><Button size="icon" variant="ghost" aria-label={`Editar ${r.title}`} onClick={() => edit(r)}><Pencil className="size-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryBoundary>
      <RewardSheet reward={editing} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
