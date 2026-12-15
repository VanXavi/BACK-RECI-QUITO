import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { PointsPage, pointsSchema } from './points-page';
import { server } from '@/test/server';
import { fail, ok, renderPage, signInAsAdmin } from '@/test/utils';

const URL = '*/api/v1';
const settings = {
  rates: [
    { material: 'PET', points_per_kg: 12, unit_weight_kg: 0.025 },
    { material: 'ALUMINUM', points_per_kg: 30, unit_weight_kg: 0.014 },
    { material: 'CARDBOARD', points_per_kg: 4, unit_weight_kg: 0.1 },
  ],
  rain_bonus_multiplier: 1.1,
  redemption_ttl_days: 30,
};

describe('pointsSchema (mismos límites que el backend)', () => {
  it('accepts the current values', () => expect(pointsSchema.safeParse(settings).success).toBe(true));
  it.each([
    ['multiplier < 1', { ...settings, rain_bonus_multiplier: 0.5 }],
    ['multiplier > 3', { ...settings, rain_bonus_multiplier: 3.5 }],
    ['ttl 0', { ...settings, redemption_ttl_days: 0 }],
    ['ttl decimal', { ...settings, redemption_ttl_days: 2.5 }],
    ['negative points', { ...settings, rates: [{ ...settings.rates[0], points_per_kg: -1 }, ...settings.rates.slice(1)] }],
    ['points > 1000', { ...settings, rates: [{ ...settings.rates[0], points_per_kg: 1001 }, ...settings.rates.slice(1)] }],
  ])('rejects %s', (_n, body) => expect(pointsSchema.safeParse(body).success).toBe(false));
});

describe('PointsPage', () => {
  beforeEach(() => signInAsAdmin());

  it('loads the current values into the form', async () => {
    server.use(http.get(`${URL}/admin/settings/points`, () => ok(settings)));
    renderPage(<PointsPage />);
    expect(await screen.findByLabelText('Multiplicador (1.00 – 3.00)')).toHaveValue(1.1);
    expect(screen.getByLabelText('Días (1 – 365)')).toHaveValue(30);
    expect(screen.getAllByLabelText('PUNTOS por kg').map((i) => (i as HTMLInputElement).value)).toEqual(['12', '30', '4']);
  });

  it('save is disabled until something changes', async () => {
    server.use(http.get(`${URL}/admin/settings/points`, () => ok(settings)));
    renderPage(<PointsPage />);
    expect(await screen.findByRole('button', { name: /guardar cambios/i })).toBeDisabled();
  });

  it('blocks out-of-range values on the client and sends nothing', async () => {
    let puts = 0;
    server.use(http.get(`${URL}/admin/settings/points`, () => ok(settings)), http.put(`${URL}/admin/settings/points`, () => { puts++; return ok(settings); }));
    renderPage(<PointsPage />);
    const rain = await screen.findByLabelText('Multiplicador (1.00 – 3.00)');
    const user = userEvent.setup();
    await user.clear(rain);
    await user.type(rain, '5');
    await user.click(screen.getByRole('button', { name: /guardar cambios/i }));
    expect(await screen.findByText('Multiplicador: máximo 3')).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  it('asks for confirmation, then saves the whole payload and reports success', async () => {
    let body: unknown;
    server.use(
      http.get(`${URL}/admin/settings/points`, () => ok(settings)),
      http.put(`${URL}/admin/settings/points`, async ({ request }) => { body = await request.json(); return ok({ ...settings, rain_bonus_multiplier: 1.25 }); }),
    );
    renderPage(<PointsPage />);
    const rain = await screen.findByLabelText('Multiplicador (1.00 – 3.00)');
    const user = userEvent.setup();
    await user.clear(rain);
    await user.type(rain, '1.25');
    await user.click(screen.getByRole('button', { name: /guardar cambios/i }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/posteriores/)).toBeInTheDocument();
    expect(body).toBeUndefined(); // todavía no se envió
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(body).toMatchObject({ rain_bonus_multiplier: 1.25, redemption_ttl_days: 30 }));
    expect((body as { rates: unknown[] }).rates).toHaveLength(3);
    expect(await screen.findByText(/Parámetros guardados/)).toBeInTheDocument();
  });

  it('cancelling the confirmation sends nothing', async () => {
    let puts = 0;
    server.use(http.get(`${URL}/admin/settings/points`, () => ok(settings)), http.put(`${URL}/admin/settings/points`, () => { puts++; return ok(settings); }));
    renderPage(<PointsPage />);
    const ttl = await screen.findByLabelText('Días (1 – 365)');
    const user = userEvent.setup();
    await user.clear(ttl);
    await user.type(ttl, '10');
    await user.click(screen.getByRole('button', { name: /guardar cambios/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(puts).toBe(0);
  });

  it('a server 422 is shown under the field', async () => {
    server.use(
      http.get(`${URL}/admin/settings/points`, () => ok(settings)),
      http.put(`${URL}/admin/settings/points`, () => fail(422, ['redemption_ttl_days: Too big: expected number to be <=365'])),
    );
    renderPage(<PointsPage />);
    const ttl = await screen.findByLabelText('Días (1 – 365)');
    const user = userEvent.setup();
    await user.clear(ttl);
    await user.type(ttl, '300');
    await user.click(screen.getByRole('button', { name: /guardar cambios/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Too big: expected number to be <=365')).toBeInTheDocument();
  });

  it('shows a retry button when the settings cannot be loaded', async () => {
    server.use(http.get(`${URL}/admin/settings/points`, () => fail(500, 'boom')));
    renderPage(<PointsPage />);
    expect(await screen.findByText('No se pudo cargar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
