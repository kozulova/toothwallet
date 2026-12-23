import { Building2, ClipboardList, Plus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useMenuFocus } from '@/hooks/use-menu-focus';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

import { useReturnState } from './route-dialog';

const ITEMS = [
  { key: 'addVisit', to: '/visits/new', icon: ClipboardList },
  { key: 'addExpense', to: '/expenses/new', icon: Receipt },
  { key: 'addClinic', to: '/clinics/new', icon: Building2 },
] as const;

/** "Add new" in the sidebar: a menu. */
export function AddNewMenu() {
  const { t } = useTranslation();
  const { onOpenChange, onCloseAutoFocus } = useMenuFocus();
  const state = useReturnState();

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button aria-label={t('addNew.title')} className="w-full px-0">
          <Plus aria-hidden />
          <span className="hidden lg:inline">{t('addNew.title')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onCloseAutoFocus={onCloseAutoFocus} align="start" className="min-w-52">
        {ITEMS.map(({ key, to, icon: Icon }) => (
          <DropdownMenuItem key={key} asChild className="min-h-10">
            <Link to={to} state={state}>
              <Icon aria-hidden />
              {t(`actions.${key}`)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Add" in the mobile header: a sheet within reach of the thumb. */
export function AddNewSheet() {
  const { t } = useTranslation();
  const state = useReturnState();
  const [isOpen, setOpen] = useState(false);

  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button aria-label={t('addNew.title')}>
          <Plus aria-hidden />
          {t('addNew.short')}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="rounded-t-xl pb-6">
        <SheetHeader>
          <SheetTitle>{t('addNew.title')}</SheetTitle>
          <SheetDescription className="sr-only">{t('addNew.description')}</SheetDescription>
        </SheetHeader>
        <ul className="px-2">
          {ITEMS.map(({ key, to, icon: Icon }) => (
            <li key={key}>
              <Link
                to={to}
                state={state}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center gap-3 rounded-md px-2 hover:bg-accent"
              >
                <Icon aria-hidden size={20} strokeWidth={1.75} />
                {t(`actions.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
