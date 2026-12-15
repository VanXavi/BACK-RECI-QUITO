import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PageHeader, QueryBoundary, Spinner } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { applyServerErrors } from '@/lib/forms';
import { formatDecimal } from '@/lib/format';
import { keys } from '@/lib/query';
import type { Material, PointsSettings } from '@/types/api';

const LABELS: Record<Material, string> = { PET: 'Botella PET', ALUMINUM: 'Lata de aluminio', CARDBOARD: 'Cartón compacto' };

const num = (min: number, max: number, what: string) =>
  z.number({ error: `${what}: ingresa un número` }).min(min, `${what}: mínimo ${min}`).max(max, `${what}: máximo ${max}`);

// Mismos límites que valida el backend (ver `settings.schemas.ts`).
export const pointsSchema = z.object({
  rates: z.array(z.object({
    material: z.enum(['PET', 'ALUMINUM', 'CARDBOARD']),
    points_per_kg: num(0, 1000, 'PUNTOS por kg'),
    unit_weight_kg: num(0.001, 5, 'Peso por envase'),
  })).length(3),
  rain_bonus_multiplier: num(1, 3, 'Multiplicador'),
  redemption_ttl_days: num(1, 365, 'Días').refine(Number.isInteger, 'Días: debe ser un entero'),
});
export type PointsValues = z.infer<typeof pointsSchema>;

export function usePointsSettings() {
  return useQuery({ queryKey: keys.points, queryFn: async () => (await api.get<PointsSettings>('/admin/settings/points')).data });
}

function PointsForm({ initial }: { initial: PointsSettings }) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<PointsValues | null>(null);
  const form = useForm<PointsValues>({ resolver: zodResolver(pointsSchema), defaultValues: initial });
  useEffect(() => form.reset(initial), [initial, form]);

  const save = useMutation({
    mutationFn: async (v: PointsValues) => (await api.put<PointsSettings>('/admin/settings/points', v)).data,
    onSuccess: (data) => {
      qc.setQueryData(keys.points, data);
      void qc.invalidateQueries({ queryKey: ['audit'] });
      toast.success('Parámetros guardados. Aplican a las próximas entregas y canjes.');
    },
    onError: (error) => {
      const rest = applyServerErrors(form, error);
      toast.error(rest.length ? rest.join(' · ') : errorMessage(error));
    },
  });

  const errors = form.formState.errors;
  const watched = form.watch();
  const sample = (m: Material) => watched.rates?.find((r) => r.material === m);
  const base = sample('PET')?.points_per_kg ?? 0;

  return (
    <form className="space-y-6" noValidate onSubmit={form.handleSubmit((v) => setPending(v))}>
      <Card>
        <CardHeader>
          <CardTitle>Tarifa por material</CardTitle>
          <CardDescription>PUNTOS que gana un usuario por cada kg entregado y el peso con el que se cuentan los envases desviados.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {initial.rates.map((rate, i) => (
            <div key={rate.material} className="grid items-start gap-3 sm:grid-cols-[10rem_1fr_1fr]">
              <p className="pt-2 text-sm font-medium">{LABELS[rate.material]} <span className="text-muted-foreground">({rate.material})</span></p>
              <div className="space-y-1.5">
                <Label htmlFor={`ppk-${i}`}>PUNTOS por kg</Label>
                <Input id={`ppk-${i}`} type="number" step="0.01" inputMode="decimal" {...form.register(`rates.${i}.points_per_kg`, { valueAsNumber: true })} />
                {errors.rates?.[i]?.points_per_kg && <p className="text-sm text-destructive">{errors.rates[i]?.points_per_kg?.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`uwk-${i}`}>Peso por envase (kg)</Label>
                <Input id={`uwk-${i}`} type="number" step="0.001" inputMode="decimal" {...form.register(`rates.${i}.unit_weight_kg`, { valueAsNumber: true })} />
                {errors.rates?.[i]?.unit_weight_kg && <p className="text-sm text-destructive">{errors.rates[i]?.unit_weight_kg?.message}</p>}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Ejemplo: 1 kg de PET entregado = {formatDecimal(base)} PUNTOS.</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Bono por lluvia</CardTitle>
            <CardDescription>Multiplicador de PUNTOS cuando llueve en el sector del usuario (1.10 = +10 %).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Label htmlFor="rain">Multiplicador (1.00 – 3.00)</Label>
            <Input id="rain" type="number" step="0.01" inputMode="decimal" {...form.register('rain_bonus_multiplier', { valueAsNumber: true })} />
            {errors.rain_bonus_multiplier && <p className="text-sm text-destructive">{errors.rain_bonus_multiplier.message}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Caducidad de cupones y QR</CardTitle>
            <CardDescription>Días de vigencia de un canje nuevo. Al caducar no se devuelven los PUNTOS.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Label htmlFor="ttl">Días (1 – 365)</Label>
            <Input id="ttl" type="number" step="1" inputMode="numeric" {...form.register('redemption_ttl_days', { valueAsNumber: true })} />
            {errors.redemption_ttl_days && <p className="text-sm text-destructive">{errors.redemption_ttl_days.message}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>{save.isPending && <Spinner />} Guardar cambios</Button>
        <Button type="button" variant="outline" disabled={!form.formState.isDirty} onClick={() => form.reset(initial)}>Descartar</Button>
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="¿Guardar los parámetros de PUNTOS?"
        confirmLabel="Guardar"
        description={<p>Los cambios afectan a todas las entregas y canjes <strong>posteriores</strong>. El historial de PUNTOS ya acreditado no se recalcula. Quedará registrado en la auditoría.</p>}
        onConfirm={() => { if (pending) save.mutate(pending); setPending(null); }}
      />
    </form>
  );
}

export function PointsPage() {
  const query = usePointsSettings();
  return (
    <>
      <PageHeader title="Parámetros de PUNTOS" description="Controlan cuántos PUNTOS gana cada entrega y cuánto duran los cupones. Los cambios solo afectan a lo que ocurra después de guardar." />
      <QueryBoundary query={query} rows={6}>{(data) => <PointsForm initial={data} />}</QueryBoundary>
    </>
  );
}
