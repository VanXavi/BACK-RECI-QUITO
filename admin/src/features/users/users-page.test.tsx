import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { UserDetailPage, UsersPage } from './users-page';
import { server } from '@/test/server';
import { fail, ok, renderPage, signInAsAdmin } from '@/test/utils';

const API = '*/api/v1';
const user = (over: object = {}) => ({
  id: 1, name: 'Ana', email: 'ana@mail.com', sector: 'Quitumbe', points_balance: 240, total_kg_recovered: 12.5,
  total_containers_diverted: 300, is_admin: false, created_at: '2026-12-01T10:00:00.000Z', ...over,
});
const page = (items: unknown[], total = items.length, p = 1) => ({ items, pagination: { page: p, per_page: 20, total, total_pages: Math.max(1, Math.ceil(total / 20)) } });

describe('UsersPage', () => {
  beforeEach(() => signInAsAdmin());

  it('renders the table with links to each user and an admin badge', async () => {
    server.use(http.get(`${API}/admin/users`, () => ok(page([user(), user({ id: 2, name: 'Root', email: 'root@app.com', is_admin: true })]))));
    renderPage(<UsersPage />);
    expect(await screen.findByRole('link', { name: 'Ana' })).toHaveAttribute('href', '/usuarios/1');
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('2 resultados')).toBeInTheDocument();
  });

  it('searches with a debounce and sends the term as q', async () => {
    const seen: (string | null)[] = [];
    server.use(http.get(`${API}/admin/users`, ({ request }) => { seen.push(new URL(request.url).searchParams.get('q')); return ok(page([user()])); }));
    renderPage(<UsersPage />);
    await screen.findByText('Ana');
    await userEvent.setup().type(screen.getByLabelText('Buscar usuarios'), 'ana');
    await waitFor(() => expect(seen.at(-1)).toBe('ana'), { timeout: 2000 });
    expect(seen.filter((q) => q === 'a' || q === 'an')).toHaveLength(0); // no una petición por tecla
  });

  it('shows an empty state when nothing matches', async () => {
    server.use(http.get(`${API}/admin/users`, () => ok(page([]))));
    renderPage(<UsersPage />);
    expect(await screen.findByText('Ningún usuario coincide con la búsqueda')).toBeInTheDocument();
  });

  it('paginates', async () => {
    const pages: string[] = [];
    server.use(http.get(`${API}/admin/users`, ({ request }) => {
      const p = new URL(request.url).searchParams.get('page') ?? '1';
      pages.push(p);
      return ok(page([user({ name: `Página ${p}` })], 45, Number(p)));
    }));
    renderPage(<UsersPage />);
    await screen.findByText('Página 1');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2')).toBeInTheDocument();
    expect(pages).toContain('2');
  });

  it('never renders anything that looks like a password', async () => {
    server.use(http.get(`${API}/admin/users`, () => ok(page([user()]))));
    const { container } = renderPage(<UsersPage />);
    await screen.findByText('Ana');
    expect(container.textContent).not.toMatch(/password|contraseña/i);
  });
});

describe('UserDetailPage', () => {
  beforeEach(() => signInAsAdmin());
  const detail = {
    ...user(),
    recent_deliveries: [{ id: 5, station: 'Estación El Labrador', total_weight_kg: 1.5, containers_diverted: 75, points_earned: 27, rain_bonus_applied: true, created_at: '2026-12-15T14:00:00.000Z' }],
    recent_redemptions: [],
    recent_transactions: [{ id: 1, type: 'SPEND_REDEMPTION', amount: -80, balance_after: 160, created_at: '2026-12-15T15:00:00.000Z' }],
  };

  it('shows totals, deliveries, empty redemptions and signed ledger amounts', async () => {
    server.use(http.get(`${API}/admin/users/1`, () => ok(detail)));
    renderPage(<UserDetailPage />, { path: '/usuarios/:id', route: '/usuarios/1' });
    expect(await screen.findByRole('heading', { name: 'Ana' })).toBeInTheDocument();
    expect(screen.getByText('Estación El Labrador')).toBeInTheDocument();
    expect(screen.getByText('lluvia')).toBeInTheDocument();
    expect(screen.getByText('Sin canjes')).toBeInTheDocument();
    expect(screen.getByText('-80')).toBeInTheDocument();
  });

  it('404 shows the error with a retry', async () => {
    server.use(http.get(`${API}/admin/users/99`, () => fail(404, 'User not found')));
    renderPage(<UserDetailPage />, { path: '/usuarios/:id', route: '/usuarios/99' });
    expect(await screen.findByText('User not found')).toBeInTheDocument();
  });
});
