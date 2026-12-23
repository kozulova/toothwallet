import { EllipsisVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useMenuFocus } from '@/hooks/use-menu-focus';

/** The "More" menu of a list item. `label` names the item. */
export function ItemMenu({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation();
  const { onOpenChange, onCloseAutoFocus } = useMenuFocus();

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('actions.more', { item: label })}>
          <EllipsisVertical aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        onCloseAutoFocus={onCloseAutoFocus}
        align="end"
        className="min-w-44 [&_[role=menuitem]]:min-h-10"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ShowMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
}) {
  const { t } = useTranslation();
  if (!hasNextPage) return null;

  return (
    <Button
      variant="outline"
      className="mt-6"
      aria-disabled={isFetchingNextPage}
      onClick={() => !isFetchingNextPage && void fetchNextPage()}
    >
      {isFetchingNextPage ? t('states.loading') : t('actions.showMore')}
    </Button>
  );
}
