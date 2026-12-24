import { useEffect, useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { restoreSession } from '@/lib/session';

import { routes } from './routes';

export function App() {
  const [router] = useState(() => createBrowserRouter(routes));

  useEffect(() => {
    void restoreSession();
  }, []);

  return <RouterProvider router={router} />;
}
