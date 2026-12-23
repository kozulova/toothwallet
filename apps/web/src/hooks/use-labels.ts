import {
  type AttachmentKind,
  type ExpenseCategory,
  toothName,
  type TreatmentType,
} from '@toothwallet/domain';
import { useTranslation } from 'react-i18next';

import { formatDate } from '@/lib/format';
import { useSettings } from '@/lib/settings';

/** Texts for stored codes, in the current language and date format. */
export function useLabels() {
  const { t } = useTranslation();
  const { dateFormat } = useSettings();

  return {
    date: (date: string) => formatDate(date, dateFormat),
    treatment: (type: TreatmentType) => t(`types.${type}`),
    category: (category: ExpenseCategory) => t(`types.${category}`),
    attachmentKind: (kind: AttachmentKind) => t(`attachmentKinds.${kind}`),
    /** "16, upper right first molar" */
    tooth: (toothNumber: number) => `${toothNumber}, ${toothName(toothNumber)}`,
  };
}
