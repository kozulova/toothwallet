import type { RouteObject } from 'react-router';

import { AppLayout } from '@/components/layout/app-layout';
import { NotFoundPage } from '@/pages/not-found-page';

/**
 * Pages load when they are first opened. Routes inside "expenses", "clinics" and "settings" are
 * dialogs: they have their own address and appear over the page.
 */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    HydrateFallback: () => null,
    children: [
      { index: true, lazy: () => import('@/pages/overview-page') },
      { path: 'history', lazy: () => import('@/pages/history-page') },
      { path: 'history/teeth', lazy: () => import('@/pages/teeth-page') },
      { path: 'history/teeth/:toothNumber', lazy: () => import('@/pages/tooth-history-page') },
      { path: 'history/files', lazy: () => import('@/pages/files-page') },
      { path: 'visits/new', lazy: () => import('@/pages/new-visit-page') },
      { path: 'visits/:id', lazy: () => import('@/pages/visit-page') },
      { path: 'visits/:id/edit', lazy: () => import('@/pages/edit-visit-page') },
      {
        path: 'expenses',
        lazy: () => import('@/pages/expenses-page'),
        children: [
          { path: 'new', lazy: () => import('@/features/expenses/new-expense-dialog') },
          { path: ':id/edit', lazy: () => import('@/features/expenses/edit-expense-dialog') },
        ],
      },
      {
        path: 'clinics',
        lazy: () => import('@/pages/clinics-page'),
        children: [
          { path: 'new', lazy: () => import('@/features/clinics/new-clinic-dialog') },
          { path: ':id/edit', lazy: () => import('@/features/clinics/edit-clinic-dialog') },
        ],
      },
      {
        path: 'settings',
        lazy: () => import('@/pages/settings-page'),
        children: [{ path: 'export', lazy: () => import('@/features/exports/export-dialog') }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
