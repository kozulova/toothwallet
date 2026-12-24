import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  child,
  expense,
  family,
  file,
  id,
  owner,
  page,
  reference,
  visit,
} from '@/testing/mock-data';
import { renderApp } from '@/testing/render-app';

const tom = reference(child);
const archived = { ...child, archivedAt: '2026-12-01T00:00:00.000Z' };
const FAMILY = { 'GET /families/me': family };
const tomsVisit = {
  ...visit,
  id: id(8),
  member: tom,
  expenses: [],
  expenseCount: 0,
  totalsByCurrency: [],
};

describe('records of a family', () => {
  it('names the person in every list, and limits a list to one of them', async () => {
    const { user } = renderApp('/history', { ...FAMILY, 'GET /visits': page([visit, tomsVisit]) });

    expect(await screen.findByText(/^Tom Example · Sample Dental/)).toBeTruthy();
    expect(screen.getByText(/^Ann Example · Sample Dental/)).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Family member'), 'Tom Example');
    expect(window.location.search).toBe(`?memberId=${child.id}`);
    expect(await screen.findByRole('button', { name: 'Remove filter: Tom Example' })).toBeTruthy();
    // The other views of the history stay with the same person.
    const files = screen.getByRole('link', { name: 'Files' });
    expect(files.getAttribute('href')).toBe(`/history/files?memberId=${child.id}`);
  });

  it('does not mention anyone while there is only one person', async () => {
    renderApp('/history', { 'GET /visits': page([visit]) });
    expect((await screen.findAllByText(/^Sample Dental/)).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Family member')).toBeNull();
  });

  it('offers archived members as a filter, because their records stay', async () => {
    renderApp('/expenses', {
      'GET /families/me/members': { items: [archived] },
      'GET /expenses': page([{ ...expense, member: { ...tom, isArchived: true } }]),
    });
    expect((await screen.findAllByText(/Tom Example \(archived\)/)).length).toBeGreaterThan(1);
  });
});

describe('forms', () => {
  it('never choose silently who a visit is about', async () => {
    const { sent, user } = renderApp('/visits/new', { ...FAMILY, 'POST /visits': tomsVisit });

    const field = await screen.findByLabelText<HTMLSelectElement>('Family member');
    expect(field.value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));
    expect(await screen.findByText('Choose a family member.')).toBeTruthy();
    expect(sent).toEqual([]);

    await user.selectOptions(field, 'Tom Example');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ familyMemberId: child.id }));
  });

  it('say that expenses and files move with a visit', async () => {
    const { user } = renderApp(`/visits/${visit.id}/edit`, {
      ...FAMILY,
      [`GET /visits/${visit.id}`]: visit,
    });
    const field = await screen.findByLabelText<HTMLSelectElement>('Family member');
    expect(field.value).toBe(owner.id);
    expect(screen.queryByText(/move along/)).toBeNull();
    await user.selectOptions(field, 'Tom Example');
    expect(await screen.findByText(/move along/)).toBeTruthy();
  });

  it('take the person of an expense from its visit', async () => {
    const { sent, user } = renderApp(`/expenses/new?visitId=${tomsVisit.id}`, {
      ...FAMILY,
      [`GET /visits/${tomsVisit.id}`]: tomsVisit,
      'POST /expenses': { ...expense, member: tom },
    });
    expect(await screen.findByText('Tom Example (from the visit)')).toBeTruthy();
    expect(screen.queryByLabelText('Family member')).toBeNull();

    await user.type(screen.getByLabelText('Amount'), '10');
    await user.selectOptions(screen.getByLabelText('Category'), 'crown');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ visitId: tomsVisit.id });
    expect(sent[0]?.body).not.toHaveProperty('familyMemberId');
  });

  it('ask whom a file without a link is about', async () => {
    const { sent, user } = renderApp('/history/files', {
      ...FAMILY,
      'GET /attachments': page([file]),
      'POST /attachments': file,
    });
    await user.click(await screen.findByRole('button', { name: 'Add file' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.upload(
      document.querySelector<HTMLInputElement>('input[type=file]')!,
      new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' }),
    );
    await dialog.findByLabelText('Kind of a.pdf');
    await user.click(dialog.getByRole('button', { name: 'Upload' }));
    expect(await dialog.findByText('Choose a family member.')).toBeTruthy();
    expect(sent).toEqual([]);

    await user.selectOptions(dialog.getByLabelText('Family member'), 'Tom Example');
    await user.click(dialog.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ familyMemberId: child.id }));
  });
});

describe('an archived member', () => {
  it('keeps the visit, but nothing can be added to it', async () => {
    const old = { ...tomsVisit, member: { ...tom, isArchived: true } };
    renderApp(`/visits/${old.id}`, {
      'GET /families/me/members': { items: [archived] },
      [`GET /visits/${old.id}`]: old,
    });
    expect(await screen.findByText(/nothing new can be added/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit visit' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Add expense' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add file' })).toBeNull();
  });
});

describe('teeth', () => {
  it('are always those of one person, at first the owner', async () => {
    const { user } = renderApp('/history/teeth', {
      ...FAMILY,
      'GET /teeth': {
        items: [
          {
            toothNumber: 16,
            name: 'upper right first molar',
            treatmentCount: 1,
            lastTreatedOn: '2026-12-01',
          },
        ],
      },
    });
    const field = await screen.findByLabelText<HTMLSelectElement>('Family member');
    expect(field.value).toBe(owner.id);
    const link = async () =>
      (await screen.findByRole('link', { name: /^16, upper right first molar1/ })).getAttribute(
        'href',
      );
    expect(await link()).toBe(`/history/teeth/16?memberId=${owner.id}`);
    await user.selectOptions(field, 'Tom Example');
    await waitFor(async () => expect(await link()).toContain(`memberId=${child.id}`));
  });
});
