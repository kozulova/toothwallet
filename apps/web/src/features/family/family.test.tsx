import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ageOn } from '@/lib/format';
import { alone, child, family, id, owner } from '@/testing/mock-data';
import { inOrder, renderApp } from '@/testing/render-app';

const problem = (status: number, code: string, errors?: object[]) =>
  Response.json(
    { type: 'about:blank', title: 'x', status, code, detail: 'x', requestId: 'x', errors },
    { status },
  );
const MEMBERS = '/families/me/members';
const CHILD = `${MEMBERS}/${child.id}`;
const OWNER = `${MEMBERS}/${owner.id}`;

describe('family page', () => {
  it('shows the family name, and the owner apart from the others', async () => {
    renderApp('/family', { 'GET /families/me': family });

    const you = within(await screen.findByRole('region', { name: 'You' }));
    expect(you.getByText('Ann Example')).toBeTruthy();
    expect(you.getByText('Account owner')).toBeTruthy();
    const others = within(screen.getByRole('region', { name: 'Family members' }));
    expect(others.getByText('Tom Example')).toBeTruthy();
    expect(others.getByText(/^Child · \d+ years old$/)).toBeTruthy();
    expect(others.queryByText('Ann Example')).toBeNull();
    expect(screen.getByRole('main').textContent).toContain('Example');
    expect(document.body.textContent).not.toMatch(/[0-9a-f]{24}/);
  });

  it('explains an empty family', async () => {
    renderApp('/family', { 'GET /families/me': alone });
    expect(await screen.findByText(/They do not need an account/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add family member' })).toBeTruthy();
    expect(screen.queryByText('Archived')).toBeNull();
  });

  it('offers to try again after a failure', async () => {
    const { user } = renderApp('/family', {
      'GET /families/me': inOrder(problem(500, 'INTERNAL_ERROR'), family),
    });
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Tom Example')).toBeTruthy();
  });

  it('needs someone who is signed in', async () => {
    const { all } = renderApp('/family', { 'POST /auth/refresh': problem(401, 'UNAUTHENTICATED') });
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(all.some(({ path }) => path.startsWith('/families'))).toBe(false);
  });

  it('renames the family', async () => {
    const { sent, user } = renderApp('/family/name', {
      'PATCH /families/me': { ...family, name: 'Novak' },
    });
    const name = await screen.findByLabelText('Family name');
    await user.clear(name);
    await user.type(name, 'Novak');
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Family renamed')).toBeTruthy();
    expect(sent).toMatchObject([{ path: '/families/me', body: { name: 'Novak' } }]);
  });
});

describe('member form', () => {
  it('adds a member and never offers a second owner', async () => {
    const { sent, user } = renderApp('/family/new', {
      'GET /families/me': inOrder(alone, family),
      [`POST ${MEMBERS}`]: Response.json(child, { status: 201 }),
    });

    const relationship = await screen.findByLabelText<HTMLSelectElement>('Relationship');
    expect(Array.from(relationship.options, ({ text }) => text)).toEqual([
      'Choose',
      'Spouse',
      'Child',
      'Other',
    ]);

    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Enter a first name.')).toBeTruthy();
    expect(screen.getByText('Choose a relationship.')).toBeTruthy();
    await user.type(screen.getByLabelText(/^Date of birth/), '2999-01-01');
    expect(await screen.findByText("The date can't be in the future.")).toBeTruthy();
    expect(sent).toEqual([]);

    await user.clear(screen.getByLabelText(/^Date of birth/));
    await user.type(screen.getByLabelText('First name'), 'Tom');
    await user.selectOptions(relationship, 'child');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Tom Example added')).toBeTruthy();
    expect(window.location.pathname).toBe('/family');
    expect(await screen.findByRole('link', { name: 'Tom Example' })).toBeTruthy();
    const body = { firstName: 'Tom', lastName: null, relationship: 'child', dateOfBirth: null };
    expect(sent).toEqual([{ method: 'POST', path: MEMBERS, body }]);
  });

  it('keeps the entries when saving fails', async () => {
    const { user } = renderApp(`/family/${child.id}/edit`, {
      [`GET ${CHILD}`]: child,
      [`PATCH ${CHILD}`]: inOrder(
        problem(500, 'INTERNAL_ERROR'),
        problem(400, 'VALIDATION_ERROR', [
          { path: 'dateOfBirth', code: 'DATE_IN_FUTURE', message: 'x' },
        ]),
        { ...child, firstName: 'Thomas' },
      ),
    });
    const name = await screen.findByLabelText<HTMLInputElement>('First name');
    await user.clear(name);
    await user.type(name, 'Thomas');
    const save = screen.getByRole('button', { name: 'Save profile' });
    await user.click(save);
    expect(await screen.findByText(/This could not be saved/)).toBeTruthy();
    expect(name.value).toBe('Thomas');
    await user.click(save);
    expect(await screen.findByText("The date can't be in the future.")).toBeTruthy();
    await user.click(save);
    expect(await screen.findByText('Profile saved')).toBeTruthy();
  });

  it('edits the profile of the owner without a relationship', async () => {
    const { sent, user } = renderApp(`/family/${owner.id}/edit`, {
      [`GET ${OWNER}`]: owner,
      [`PATCH ${OWNER}`]: owner,
    });
    await user.type(await screen.findByLabelText('First name'), 'a');
    expect(screen.getByRole('dialog', { name: 'Edit your profile' })).toBeTruthy();
    expect(screen.queryByLabelText('Relationship')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() =>
      expect(sent.map(({ body }) => body)).toEqual([
        { firstName: 'Anna', lastName: 'Example', dateOfBirth: null },
      ]),
    );
  });
});

describe('member page', () => {
  it('opens from the family and shows the date of birth', async () => {
    const { user } = renderApp('/family', {
      'GET /families/me': family,
      [`GET ${CHILD}`]: child,
    });
    await user.click(await screen.findByRole('link', { name: 'Tom Example' }));
    expect(await screen.findByText(/^5 Mar 2018 \(\d+ years old\)$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeTruthy();
  });

  it('does not offer to archive the owner', async () => {
    renderApp(`/family/${owner.id}`, { [`GET ${OWNER}`]: owner });
    expect(await screen.findByRole('link', { name: 'Edit your profile' })).toBeTruthy();
    expect(screen.getByText('Not recorded')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
  });

  it('explains a member who does not exist', async () => {
    renderApp(`/family/${id(1)}`, { [`GET ${MEMBERS}/${id(1)}`]: problem(404, 'NOT_FOUND') });
    expect(await screen.findByText(/no longer in your family/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to Family' })).toBeTruthy();
  });
});

describe('archiving', () => {
  it('asks first, and shows a failure inside the question', async () => {
    const { sent, user } = renderApp('/family', {
      'GET /families/me': inOrder(family, alone),
      [`DELETE ${CHILD}`]: inOrder(problem(500, 'x'), new Response(null, { status: 200 })),
    });
    const open = async () => {
      await user.click(await screen.findByRole('button', { name: 'More actions for Tom Example' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Archive' }));
      return within(await screen.findByRole('alertdialog', { name: 'Archive Tom Example?' }));
    };

    await user.click((await open()).getByRole('button', { name: 'Cancel' }));
    expect(sent).toEqual([]);

    const question = await open();
    expect(question.getByText(/Nothing is deleted/)).toBeTruthy();
    await user.click(question.getByRole('button', { name: 'Archive' }));
    expect(await question.findByRole('alert')).toBeTruthy();
    await user.click(question.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Tom Example archived')).toBeTruthy();
    expect(await screen.findByText(/They do not need an account/)).toBeTruthy();
  });

  it('restores an archived member', async () => {
    const archived = { ...child, archivedAt: '2026-12-01T00:00:00.000Z' };
    const { sent, user } = renderApp('/family', {
      'GET /families/me': inOrder(alone, family),
      [`GET ${MEMBERS}`]: inOrder({ items: [archived] }, { items: [] }),
      [`POST ${CHILD}/restore`]: child,
    });
    await user.click(await screen.findByRole('button', { name: 'Restore Tom Example' }));
    expect(await screen.findByText('Tom Example restored')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Archived' })).toBeNull());
    expect(sent).toMatchObject([{ method: 'POST', path: `${CHILD}/restore` }]);
  });
});

it.each([
  ['2026-12-24', '2018-12-24', 8],
  ['2026-12-23', '2018-12-24', 7],
  ['2026-12-24', '2026-01-01', 0],
  ['2027-02-28', '2024-02-29', 2],
])('on %s, someone born on %s is %i', (date, dateOfBirth, age) => {
  expect(ageOn(date, dateOfBirth)).toBe(age);
});
