import type { RecordSource } from '@toothwallet/domain';
import { Bot } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Marks records that an AI agent created. */
export function AgentLabel({ source }: { source: RecordSource }) {
  const { t } = useTranslation();
  if (source !== 'mcp') return null;

  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Bot aria-hidden size={16} />
      {t('addedByAgent')}
    </p>
  );
}
