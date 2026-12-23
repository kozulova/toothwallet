import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useHealth } from './use-health';

/** Tells the user when the local API or its database is not running. */
export function ConnectionBanner() {
  const { t } = useTranslation();
  const health = useHealth();

  let message: string | undefined;
  if (health.isError) message = t('connection.apiDown');
  else if (health.data?.database === 'down') message = t('connection.databaseDown');

  return (
    <div role="status">
      {message && (
        <p className="flex items-center gap-2 bg-destructive-soft px-4 py-3 text-sm md:px-6">
          <TriangleAlert aria-hidden size={20} className="shrink-0 text-destructive" />
          {message}
        </p>
      )}
    </div>
  );
}
