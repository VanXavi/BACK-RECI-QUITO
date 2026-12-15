import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { Route, Routes } from 'react-router';
import { LoginPage } from './login-page';
import { RequireAdmin } from './require-admin';
import { server } from '@/test/server';
import { fail, ok, renderPage } from '@/test/utils';
import { useAuth } from '@/stores/auth';

const URL = '*/api/v1';
const session = { access_token: 'acc', refresh_token: 'ref', token_type: 'Bearer', expires_in: 900, user: { id: 1, name: 'admin', email: 'admin@app.com', sector: null, points_balance: 0, is_admin: true } };

describe('LoginPage', () => {
  const fill = async (email: string, password: string) => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Correo'), email);
    await user.type(screen.getByLabelText('Contraseña'), password);
    await user.click(screen.getByRole('button', { name: /ingresar/i }));
  };

  it('validates empty fields before calling the API', async () => {
    renderPage(<LoginPage />, { path: '/login', route: '/login' });
    await userEvent.setup().click(screen.getByRole('button', { name: /ingresar/i }));
    expect(await screen.findByText('Ingresa tu correo')).toBeInTheDocument();
    expect(screen.getByText('Ingresa tu contraseña')).toBeInTheDocument();
  });

  it('rejects a malformed email', async () => {
    renderPage(<LoginPage />, { path: '/login', route: '/login' });
    await fill('no-es-correo', 'x');
    expect(await screen.findByText('Correo no válido')).toBeInTheDocument();
  });

  it('shows the server message on bad credentials', async () => {
    server.use(http.post(`${URL}/auth/login`, () => fail(401, 'Invalid email or password')));
    renderPage(<LoginPage />, { path: '/login', route: '/login' });
    await fill('admin@app.com', 'wrong');
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('tells a non-admin account why it cannot enter', async () => {
    server.use(
      http.post(`${URL}/auth/login`, () => ok(session)),
      http.get(`${URL}/admin/me`, () => fail(403, 'Administrator access required')),
      http.post(`${URL}/auth/logout`, () => new Response(null, { status: 204 })),
    );
    renderPage(<LoginPage />, { path: '/login', route: '/login' });
    await fill('ana@mail.com', 'secret123');
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta cuenta no es administradora');
    expect(useAuth.getState().accessToken).toBeNull();
  });

  it('on success authenticates and leaves the login page', async () => {
    server.use(
      http.post(`${URL}/auth/login`, () => ok(session)),
      http.get(`${URL}/admin/me`, () => ok({ id: 1, name: 'admin', email: 'admin@app.com', is_admin: true })),
    );
    renderPage(<LoginPage />, { path: '/login', route: '/login' });
    await fill('admin@app.com', 'Password12345!');
    await waitFor(() => expect(screen.getByText('otra ruta')).toBeInTheDocument());
    expect(useAuth.getState().status).toBe('authenticated');
  });
});

describe('RequireAdmin', () => {
  const tree = (
    <Routes>
      <Route element={<RequireAdmin />}><Route path="/secret" element={<p>zona privada</p>} /></Route>
      <Route path="/login" element={<p>pantalla de login</p>} />
    </Routes>
  );

  it('shows a loading state while the session is being restored', () => {
    useAuth.setState({ status: 'checking' });
    renderPage(tree, { path: '*', route: '/secret' });
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
    expect(screen.queryByText('zona privada')).not.toBeInTheDocument();
  });

  it('redirects anonymous visitors to the login', () => {
    useAuth.setState({ status: 'anonymous' });
    renderPage(tree, { path: '*', route: '/secret' });
    expect(screen.getByText('pantalla de login')).toBeInTheDocument();
  });

  it('lets an authenticated admin through', () => {
    useAuth.setState({ status: 'authenticated' });
    renderPage(tree, { path: '*', route: '/secret' });
    expect(screen.getByText('zona privada')).toBeInTheDocument();
  });
});
