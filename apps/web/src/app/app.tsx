import { useEffect, useState } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { restoreSession } from '@/lib/session';

import { routes } from './routes';

/**
 * An address such as "//example.com" is a page of this app, but the browser and the router take the
 * same text for another website as soon as the app navigates to it. A link could be made like that
 * on purpose.
 */
function createRouter() {
  const { pathname, search, hash } = window.location;
  if (pathname.startsWith('//')) {
    window.history.replaceState(null, '', pathname.replace(/^\/+/, '/') + search + hash);
  }
  return createBrowserRouter(routes);
}

export function App() {
  const [router] = useState(createRouter);

  useEffect(() => {
    void restoreSession();
  }, []);

  return <RouterProvider router={router} />;
}
