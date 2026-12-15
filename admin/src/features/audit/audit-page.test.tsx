import { screen } from '@testing-library/react';
import { http } from 'msw';
import { AuditPage, describeChange } from './audit-page';
import { server } from '@/test/server';
import { ok, renderPage, signInAsAdmin } from '@/test/utils';

describe('describeChange', () => {
  it('lists only the fields that changed', () => {
    expect(describeChange({ before: { a: 1, b: 2 }, after: { a: 1, b: 3 } })).toBe('b: 2 → 3');
  });
  it('says so when nothing changed', () => {
    expect(describeChange({ before: { a: 1 }, after: { a: 1 } })).toBe('Sin cambios de valores');
  });
  it('shows the created / deleted object when only one side exists', () => {
    expect(describeChange({ before: null, after: { keyword: 'pifo' } })).toContain('"keyword": "pifo"');
    expect(describeChange({ before: { keyword: 'pifo' }, after: null })).toContain('"keyword": "pifo"');
  });
});

describe('AuditPage', () => {
  it('renders who did what, with friendly entity names', async () => {
    signInAsAdmin();
    server.use(http.get('*/api/v1/admin/audit-log', () => ok({
      items: [{ id: 1, action: 'update', entity: 'points_settings', entity_id: null, before: { rain: 1.1 }, after: { rain: 1.25 }, created_at: '2026-12-15T15:00:00.000Z', admin_id: 1, admin_name: 'admin' }],
      pagination: { page: 1, per_page: 20, total: 1, total_pages: 1 },
    })));
    renderPage(<AuditPage />);
    expect(await screen.findByText('Parámetros de PUNTOS')).toBeInTheDocument();
    expect(screen.getByText('Modificó')).toBeInTheDocument();
    expect(screen.getByText('rain: 1.1 → 1.25')).toBeInTheDocument();
  });
});
