import type { PermissionModule } from '@toursaas/contracts';

export interface NavItem {
  href: string;
  label: string;
  /** Hidden unless the role can read this module. Omit for items everyone sees. */
  module?: PermissionModule;
  /** Sub-menu shown as a dropdown under this item. */
  children?: { href: string; label: string }[];
}
export interface NavGroup {
  /** Small heading above the group. Empty for the first and standalone items. */
  title: string;
  items: NavItem[];
}

/** Same grouping as the demo dashboard. Add each screen to its group when its slice is built. */
export const NAV_GROUPS: NavGroup[] = [
  { title: '', items: [{ href: '/dashboard', label: 'Dashboard' }] },
  {
    title: 'Sales',
    items: [
      { href: '/leads', label: 'Leads', module: 'leads' },
      { href: '/customers', label: 'Customers', module: 'customers' },
      { href: '/itineraries', label: 'Itineraries', module: 'itineraries' },
      { href: '/bookings', label: 'Bookings', module: 'bookings' },
    ],
  },
  {
    title: '',
    items: [
      {
        href: '/catalogue',
        label: 'Catalogue',
        module: 'catalogue',
        children: [
          { href: '/catalogue/destinations', label: 'Destinations' },
          { href: '/catalogue/hotels', label: 'Hotels' },
          { href: '/catalogue/vehicles', label: 'Vehicles' },
          { href: '/catalogue/routes', label: 'Routes' },
          { href: '/catalogue/activities', label: 'Activities' },
        ],
      },
    ],
  },
  { title: '', items: [{ href: '/team', label: 'Team', module: 'team' }] },
  {
    title: 'Settings',
    items: [
      { href: '/settings', label: 'Agency profile', module: 'settings' },
      { href: '/plan', label: 'My plan', module: 'settings' },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Every link, with dropdown children flattened (for the phone bar). */
export const NAV_LINKS = NAV.flatMap((n) => (n.children ? n.children : [n]));
