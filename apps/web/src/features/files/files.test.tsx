import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { MAX_FILE_BYTES } from '@toothwallet/domain';
import { describe, expect, it, vi } from 'vitest';

import { file, page, visit } from '@/testing/mock-data';
import { inOrder, renderApp } from '@/testing/render-app';

const pdf = (name: string) => new File(['%PDF-1.7'], name, { type: 'application/pdf' });

async function choose(user: UserEvent, ...files: File[]): Promise<void> {
  await screen.findByRole('button', { name: 'Choose files' });
  await user.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, files);
}

const filesSent = (sent: { path: string; body: unknown }[]) =>
  sent
    .filter(({ path }) => path === '/attachments')
    .map(({ body }) => {
      const { file: content, ...fields } = body as { file: File };
      return { ...fields, name: content.name };
    });

describe('choosing files', () => {
  it('explains why a file is not accepted and does not send it', async () => {
    const { sent, user } = renderApp('/visits/new');
    const tooLarge = pdf('large.pdf');
    Object.defineProperty(tooLarge, 'size', { value: MAX_FILE_BYTES + 1 });

    await choose(user, new File(['<html>'], 'fake.pdf', { type: 'application/pdf' }), tooLarge);

    await screen.findByText(/doesn't match its name/);
    screen.getByText('This file is larger than 20 MB.');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));
    expect(filesSent(sent)).toEqual([]);
  });
});

describe('saving with files', () => {
  const answers = { 'POST /visits': visit, [`GET /visits/${visit.id}`]: visit };

  it('uploads files after the visit was saved, linked to it', async () => {
    const { sent, user } = renderApp('/visits/new', { ...answers, 'POST /attachments': file });

    await choose(user, pdf('scan.pdf'));
    await user.selectOptions(await screen.findByLabelText('Kind of scan.pdf'), 'xray');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    await screen.findByRole('heading', { level: 1, name: '1 Dec 2026' });
    expect(sent.map(({ path }) => path)).toEqual(['/visits', '/attachments']);
    expect(filesSent(sent)).toEqual([{ kind: 'xray', visitId: visit.id, name: 'scan.pdf' }]);
  });

  it('keeps the saved visit when an upload fails, and offers to try again', async () => {
    const { sent, user } = renderApp('/visits/new', answers);

    await choose(user, pdf('scan.pdf'));
    await screen.findByLabelText('Kind of scan.pdf');
    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    await screen.findByText('1 file was not uploaded.');
    await screen.findByRole('heading', { level: 1, name: '1 Dec 2026' });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(filesSent(sent)).toHaveLength(2));
    expect(sent.filter(({ path }) => path === '/visits')).toHaveLength(1);
  });
});

describe('files page', () => {
  it('opens, downloads and deletes a file', async () => {
    const { all, sent, user } = renderApp('/history/files', {
      'GET /attachments': page([file]),
      [`GET /attachments/${file.id}/content`]: inOrder(new Response('one'), new Response('two')),
      [`DELETE /attachments/${file.id}`]: new Response(null, { status: 200 }),
    });

    const content = { path: `/attachments/${file.id}/content`, token: 'token-1' };
    const loads = () => all.filter(({ path }) => path === content.path);
    const tab = { location: { replace: vi.fn() }, close: vi.fn() };
    vi.stubGlobal('open', () => tab);
    await user.click(await screen.findByRole('button', { name: 'Open receipt.pdf' }));
    await waitFor(() =>
      expect(tab.location.replace).toHaveBeenCalledWith(expect.stringMatching(/^blob:/)),
    );
    expect(loads()).toMatchObject([content]);

    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    await user.click(screen.getByRole('button', { name: 'More actions for receipt.pdf' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download' }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(loads()).toMatchObject([content, content]);

    await user.click(screen.getByRole('button', { name: 'More actions for receipt.pdf' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete file' }));
    const question = await screen.findByRole('alertdialog', { name: 'Delete receipt.pdf?' });
    expect(sent).toEqual([]);
    await user.click(within(question).getByRole('button', { name: 'Delete file' }));
    await waitFor(() => expect(sent).toMatchObject([{ method: 'DELETE' }]));
  });
});
