import { Navigate, type RouteObject } from 'react-router';

import { AppLayout } from '@/components/layout/app-layout';
import { RequireUser } from '@/features/auth/require-user';
import { NotFoundPage } from '@/pages/not-found-page';

/**
 * Pages load when they are first opened. Routes inside "expenses", "clinics", "family" and "settings" are
 * dialogs: they have their own address and appear over the page. Everything except the public
 * pages needs someone who is signed in. Without anyone, "/" is the landing page.
 */
export const routes: RouteObject[] = [
  // An older address. Signing in is part of the landing page.
  { path: 'login', element: <Navigate to="/" replace /> },
  ...['privacy', 'terms', 'contact'].map((path) => ({
    path,
    lazy: () => import('@/pages/info-page'),
    HydrateFallback: () => null,
  })),
  {
    element: <RequireUser />,
    HydrateFallback: () => null,
    children: [
      {
        element: <AppLayout />,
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
            path: 'family',
            lazy: () => import('@/pages/family-page'),
            children: [
              { path: 'new', lazy: () => import('@/features/family/new-member-dialog') },
              { path: 'name', lazy: () => import('@/features/family/family-name-dialog') },
              { path: ':id/edit', lazy: () => import('@/features/family/edit-member-dialog') },
            ],
          },
          { path: 'family/:id', lazy: () => import('@/pages/member-page') },
          {
            path: 'settings',
            lazy: () => import('@/pages/settings-page'),
            children: [{ path: 'export', lazy: () => import('@/features/exports/export-dialog') }],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
