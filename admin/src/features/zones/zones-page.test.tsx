import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { ZonesPage } from './zones-page';
import { server } from '@/test/server';
import { ok, renderPage, signInAsAdmin } from '@/test/utils';

const URL = '*/api/v1';
const rules = [
  { id: 1, zone: 'VALLES', keyword: 'cumbay', position: 10, enabled: true },
  { id: 2, zone: 'NORTE', keyword: 'carolina', position: 20, enabled: true },
  { id: 3, zone: 'SUR', keyword: 'quitumbe', position: 30, enabled: false },
];

describe('ZonesPage', () => {
  beforeEach(() => {
    signInAsAdmin();
    server.use(http.get(`${URL}/admin/sector-rules`, () => ok(rules)));
  });

  it('lists the rules in priority order and filters by keyword', async () => {
    renderPage(<ZonesPage />);
    await screen.findByText('cumbay');
    const rows = screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1]?.textContent);
    expect(rows).toEqual(['cumbay', 'carolina', 'quitumbe']);
    await userEvent.setup().type(screen.getByLabelText('Filtrar por palabra clave'), 'carol');
    expect(screen.queryByText('cumbay')).not.toBeInTheDocument();
    expect(screen.getByText('carolina')).toBeInTheDocument();
  });

  it('preview shows the zone and the rule that matched', async () => {
    server.use(http.post(`${URL}/admin/sector-rules/preview`, async ({ request }) => {
      const { sector } = (await request.json()) as { sector: string };
      return ok({ sector, zone: 'VALLES', rule: rules[0] });
    }));
    renderPage(<ZonesPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Sector a probar'), 'Cumbayá · Quito');
    await user.click(screen.getByRole('button', { name: 'Probar' }));
    const result = await screen.findByTestId('preview-result');
    expect(result).toHaveTextContent('Cumbayá · Quito');
    expect(result).toHaveTextContent('Valles');
    expect(result).toHaveTextContent('cumbay');
  });

  it('preview explains the CENTRO default when nothing matches', async () => {
    server.use(http.post(`${URL}/admin/sector-rules/preview`, () => ok({ sector: 'Pifo', zone: 'CENTRO', rule: null })));
    renderPage(<ZonesPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Sector a probar'), 'Pifo');
    await user.click(screen.getByRole('button', { name: 'Probar' }));
    expect(await screen.findByTestId('preview-result')).toHaveTextContent('sin coincidencia');
  });

  it('adding a rule posts zone and keyword and clears the field', async () => {
    let body: unknown;
    server.use(http.post(`${URL}/admin/sector-rules`, async ({ request }) => { body = await request.json(); return ok({ id: 9, zone: 'NORTE', keyword: 'pifo', position: 40, enabled: true }, 201); }));
    renderPage(<ZonesPage />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('Palabra clave');
    await user.type(input, 'Pifo');
    await user.click(screen.getByRole('button', { name: /añadir/i }));
    await waitFor(() => expect(body).toEqual({ zone: 'NORTE', keyword: 'Pifo' }));
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('the add button needs at least 2 characters', async () => {
    renderPage(<ZonesPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Palabra clave'), 'a');
    expect(screen.getByRole('button', { name: /añadir/i })).toBeDisabled();
  });

  it('toggling a rule patches only enabled', async () => {
    let body: unknown;
    server.use(http.patch(`${URL}/admin/sector-rules/3`, async ({ request }) => { body = await request.json(); return ok({ ...rules[2], enabled: true }); }));
    renderPage(<ZonesPage />);
    await userEvent.setup().click(await screen.findByRole('switch', { name: 'Activar quitumbe' }));
    await waitFor(() => expect(body).toEqual({ enabled: true }));
  });

  it('deleting asks for confirmation first', async () => {
    let deleted = false;
    server.use(http.delete(`${URL}/admin/sector-rules/2`, () => { deleted = true; return new Response(null, { status: 204 }); }));
    renderPage(<ZonesPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Borrar carolina' }));
    expect(deleted).toBe(false);
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(deleted).toBe(true));
  });

  it('moving a rule down swaps its position with the next one', async () => {
    const patches: unknown[] = [];
    server.use(http.patch(`${URL}/admin/sector-rules/:id`, async ({ request, params }) => { patches.push({ id: Number(params.id), ...(await request.json() as object) }); return ok(rules[0]); }));
    renderPage(<ZonesPage />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Bajar cumbay' }));
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(patches).toEqual([{ id: 1, position: 20 }, { id: 2, position: 10 }]);
  });

  it('the first rule cannot move up and the last cannot move down', async () => {
    renderPage(<ZonesPage />);
    expect(await screen.findByRole('button', { name: 'Subir cumbay' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bajar quitumbe' })).toBeDisabled();
  });
});
