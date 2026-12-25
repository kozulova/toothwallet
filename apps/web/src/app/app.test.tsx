import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { clinic, expense, id, owner, page, visit } from '@/testing/mock-data';
import { renderApp } from '@/testing/render-app';

const problem = (status: number, code: string, errors?: object[]) =>
  Response.json(
    { type: 'about:blank', title: 'x', status, code, detail: 'x', requestId: 'x', errors },
    { status },
  );

describe('navigation and states', () => {
  it('welcomes a new user without empty charts', async () => {
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Welcome to Toothwallet' })).toBeTruthy();
    expect(screen.queryByText('Spending over time')).toBeNull();
    const [navigation] = screen.getAllByRole('navigation', { name: 'Main navigation' });
    const names = within(navigation!)
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label'));
    expect(names).toEqual([
      'Overview',
      'Dental History',
      'Expenses',
      'Clinics',
      'Family',
      'Settings',
    ]);
  });

  it('says so when the database is not running, and offers to try again', async () => {
    renderApp('/history', {
      'GET /health': Response.json(
        { status: 'unavailable', version: '0.1.0', database: 'down' },
        { status: 503 },
      ),
      'GET /visits': problem(500, 'INTERNAL_ERROR'),
    });

    expect(await screen.findByText(/can't reach its database/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('explains a missing record and an unknown address', async () => {
    renderApp(`/visits/${id(9)}`, { [`GET /visits/${id(9)}`]: problem(404, 'NOT_FOUND') });
    expect(await screen.findByText('This visit no longer exists.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Dental visit');
  });

  it('stays usable when a link looks like another website', async () => {
    const { user } = renderApp(`${window.location.origin}//example.com/`);
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(window.location.pathname).toBe('/example.com/');

    const sidebar = within(screen.getByRole('complementary'));
    await user.click(sidebar.getByRole('button', { name: 'Add new' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add clinic' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(window.location.pathname).toBe('/example.com/'));
  });

  it('shows a not-found page for an unknown address', async () => {
    renderApp('/unknown');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Page not found');
  });
});

describe('dialogs with their own address', () => {
  it('open when their link is clicked, and return to the page before', async () => {
    const { user } = renderApp(`/family/${owner.id}`, {
      [`GET /families/me/members/${owner.id}`]: owner,
    });
    await user.click(await screen.findByRole('link', { name: 'Edit your profile' }));
    expect(await screen.findByRole('dialog', { name: 'Edit your profile' })).toBeTruthy();
    expect(window.location.pathname).toBe(`/family/${owner.id}/edit`);

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(window.location.pathname).toBe(`/family/${owner.id}`));
  });

  it.each([
    ['Add expense', '/expenses/new'],
    ['Add clinic', '/clinics/new'],
  ])('%s opens from the menu', async (name, address) => {
    const { user } = renderApp('/history');
    const sidebar = within(await screen.findByRole('complementary'));
    await user.click(sidebar.getByRole('button', { name: 'Add new' }));
    await user.click(await screen.findByRole('menuitem', { name }));
    expect(await screen.findByRole('dialog', { name })).toBeTruthy();
    expect(window.location.pathname).toBe(address);
  });
});

describe('visit form', () => {
  it('sends only what was entered and skips an untouched treatment', async () => {
    const { user, sent } = renderApp('/visits/new', {
      'POST /visits': Response.json(visit, { status: 201 }),
      [`GET /visits/${visit.id}`]: visit,
    });

    const date = await screen.findByLabelText('Visit date');
    await user.clear(date);
    await user.type(date, '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          method: 'POST',
          path: '/visits',
          body: {
            familyMemberId: owner.id,
            visitDate: '2026-12-01',
            clinicId: null,
            dentist: null,
            notes: null,
            treatments: [],
          },
        },
      ]),
    );
    expect(await screen.findByRole('heading', { name: '1 Dec 2026' })).toBeTruthy();
  });

  it('keeps treatment IDs when editing, and shows server errors at the right treatment', async () => {
    const { user, sent } = renderApp(`/visits/${visit.id}/edit`, {
      [`GET /visits/${visit.id}`]: visit,
      [`PATCH /visits/${visit.id}`]: problem(400, 'VALIDATION_ERROR', [
        { path: 'treatments.0.description', code: 'TOO_LONG', message: 'x' },
      ]),
    });

    await user.type(await screen.findByLabelText(/Description/), 'Ceramic');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    expect(await screen.findByText('Use 500 characters or fewer.')).toBeTruthy();
    expect(sent[0]?.body).toMatchObject({
      treatments: [{ id: visit.treatments[0]?.id, type: 'crown', description: 'Ceramic' }],
    });
  });
});

describe('choosing a clinic', () => {
  it('says so when the clinics could not be loaded, and does not offer to add one', async () => {
    const { user } = renderApp(`/visits/${visit.id}/edit`, {
      [`GET /visits/${visit.id}`]: visit,
      'GET /clinics': problem(500, 'INTERNAL_ERROR'),
    });

    // The saved clinic keeps its name. "No clinic" would look as if it was lost.
    const field = await screen.findByRole('combobox', { name: /^Clinic/ });
    expect(field.textContent).toBe(visit.clinic?.name);

    await user.click(field);
    await user.type(await screen.findByRole('combobox', { name: /Search/ }), 'New');
    expect(await screen.findByText('This could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('Nothing found.')).toBeNull();
    expect(screen.queryByText(/Create/)).toBeNull();
  });
});

describe('expense form', () => {
  it('asks for what is missing, then saves an exact decimal string', async () => {
    const { user, sent } = renderApp('/expenses/new', {
      'POST /expenses': Response.json(expense, { status: 201 }),
    });
    const dialog = within(await screen.findByRole('dialog'));

    await user.click(await dialog.findByRole('button', { name: 'Save expense' }));
    expect(await dialog.findByText('Enter an amount.')).toBeTruthy();
    expect(dialog.getByText('Choose a category.')).toBeTruthy();
    expect(sent).toEqual([]);

    await user.type(dialog.getByLabelText('Amount'), '1234,5');
    expect(await dialog.findByText('$1,234.50 USD')).toBeTruthy();
    await user.selectOptions(dialog.getByLabelText('Category'), 'crown');
    await user.click(dialog.getByRole('button', { name: 'Save expense' }));

    await waitFor(() =>
      expect(sent[0]?.body).toMatchObject({ amount: '1234.5', currency: 'USD', visitId: null }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('amounts', () => {
  it('explains what is wrong, also while other fields are missing', async () => {
    const { user } = renderApp('/expenses/new');

    const amount = await screen.findByLabelText('Amount');
    await user.type(amount, '1,234.50');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await screen.findByText(/without thousands separators/);

    await user.clear(amount);
    await user.type(amount, '1.234');
    await screen.findByText('USD amounts can have up to 2 decimals.');
  });
});

describe('clinics', () => {
  it('CLN-3: explains why a clinic in use cannot be deleted, without asking the server', async () => {
    const { user, sent } = renderApp('/clinics');

    await user.click(
      await screen.findByRole('button', { name: `More actions for ${clinic.name}` }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete clinic' }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('It is used by 2 visits and 1 expense.')).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'View visits' }).getAttribute('href')).toBe(
      `/history?clinicId=${clinic.id}`,
    );
    expect(sent).toEqual([]);
  });

  it('deletes an unused clinic after confirmation', async () => {
    const unused = { ...clinic, visitCount: 0, expenseCount: 0, totalsByCurrency: [] };
    const { user, sent } = renderApp('/clinics', {
      'GET /clinics': page([unused]),
      [`DELETE /clinics/${clinic.id}`]: new Response(null, { status: 204 }),
    });

    await user.click(
      await screen.findByRole('button', { name: `More actions for ${clinic.name}` }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete clinic' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' }));
    await user.click(dialog.getByRole('button', { name: 'Delete clinic' }));

    await waitFor(() =>
      expect(sent).toEqual([{ method: 'DELETE', path: `/clinics/${clinic.id}`, body: undefined }]),
    );
  });
});
