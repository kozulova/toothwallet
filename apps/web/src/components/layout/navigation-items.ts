import {
  Building2,
  ClipboardList,
  LayoutDashboard,
  type LucideIcon,
  Receipt,
  Settings,
  Users,
} from 'lucide-react';

export const SECTIONS = [
  'overview',
  'history',
  'expenses',
  'clinics',
  'family',
  'settings',
] as const;

export type Section = (typeof SECTIONS)[number];

/** Visits have their own addresses but belong to Dental History. */
export const isInSection = (section: Section, pathname: string): boolean =>
  section === 'history' && pathname.startsWith('/visits');

export const NAVIGATION_ITEMS: readonly { section: Section; to: string; icon: LucideIcon }[] = [
  { section: 'overview', to: '/', icon: LayoutDashboard },
  { section: 'history', to: '/history', icon: ClipboardList },
  { section: 'expenses', to: '/expenses', icon: Receipt },
  { section: 'clinics', to: '/clinics', icon: Building2 },
  { section: 'family', to: '/family', icon: Users },
  { section: 'settings', to: '/settings', icon: Settings },
];
