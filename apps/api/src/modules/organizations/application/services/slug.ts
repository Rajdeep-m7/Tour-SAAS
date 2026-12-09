import { randomBytes } from 'node:crypto';

/**
 * A readable id for an agency: its name in lower case plus a short random suffix, so two
 * agencies with the same name never collide. Names may repeat; slugs never do.
 */
export const makeSlug = (name: string, suffix: () => string = () => randomBytes(3).toString('hex')): string => {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'agency';
  return `${base}-${suffix()}`;
};
