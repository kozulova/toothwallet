import { LANGUAGES } from '@toothwallet/domain';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { updateSettings, useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

/** Offers the other language, under its own name, so that people find it who do not read this one. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();

  return LANGUAGES.filter((other) => other !== language).map((other) => (
    <button
      key={other}
      type="button"
      lang={other}
      onClick={() => updateSettings({ language: other })}
      className={cn('flex min-h-11 items-center gap-2 rounded-full font-medium', className)}
    >
      <Languages aria-hidden size={18} strokeWidth={1.75} />
      {t(`settings.languages.${other}`)}
    </button>
  ));
}
