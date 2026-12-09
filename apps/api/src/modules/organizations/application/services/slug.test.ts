import { describe, expect, it } from 'vitest';
import { makeSlug } from './slug';

describe('makeSlug', () => {
  const fixed = () => 'abc123';
  it('lower-cases and joins words with dashes', () => {
    expect(makeSlug('Himalaya Escapes', fixed)).toBe('himalaya-escapes-abc123');
  });
  it('strips accents, symbols and edge dashes', () => {
    expect(makeSlug('  Café & Tours!! ', fixed)).toBe('cafe-tours-abc123');
  });
  it('falls back to "agency" when nothing usable is left', () => {
    expect(makeSlug('!!!', fixed)).toBe('agency-abc123');
    expect(makeSlug('', fixed)).toBe('agency-abc123');
  });
  it('caps the readable part at 40 characters', () => {
    expect(makeSlug('a'.repeat(100), fixed)).toBe(`${'a'.repeat(40)}-abc123`);
  });
  it('two agencies with the same name still get different slugs', () => {
    expect(makeSlug('Same Name')).not.toBe(makeSlug('Same Name'));
  });
});
