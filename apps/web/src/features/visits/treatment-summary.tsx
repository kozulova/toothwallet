import type { TreatmentDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';

import { ToothTags } from '@/features/teeth/tooth-chart';
import { useLabels } from '@/hooks/use-labels';

const MAX_SHOWN = 3;

/** What was done and on which teeth, in one line. */
export function TreatmentSummary({ treatments }: { treatments: readonly TreatmentDto[] }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const teeth = [...new Set(treatments.flatMap(({ toothNumbers }) => toothNumbers))].sort(
    (a, b) => a - b,
  );
  const rest = treatments.length - MAX_SHOWN;

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        {treatments
          .slice(0, MAX_SHOWN)
          .map(({ type }) => labels.treatment(type))
          .join(', ') || t('visits.noTreatments')}
        {rest > 0 && ` ${t('more', { count: rest })}`}
      </span>
      <ToothTags teeth={teeth} />
    </span>
  );
}
