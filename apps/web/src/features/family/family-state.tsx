import type { FamilyDto } from '@toothwallet/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { RecordState } from '@/features/system/record-state';

import { useFamily } from './api';

/** For what cannot be shown before it is clear who is in the family. */
export function FamilyState({ children }: { children: (family: FamilyDto) => ReactNode }) {
  const { t } = useTranslation();

  return (
    <RecordState query={useFamily()} missing={t('states.loadFailed')}>
      {children}
    </RecordState>
  );
}
