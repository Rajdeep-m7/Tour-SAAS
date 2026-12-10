import { describe, expect, it } from 'vitest';
import { makeCodePrefix } from './codePrefix';

describe('makeCodePrefix', () => {
  it.each([
    ['Himalayan Escapes Pvt Ltd', 'HE'],
    ['Reboot Tour', 'REB'],
    ['Vastu Kitchen Holidays', 'VK'],
    ['Sunrise Travel and Tours', 'SUN'],
    ['Blue Lagoon Island Vacations Co', 'BLIV'],
    ['A B C D E F', 'ABCD'],
    ['Agency', 'AGE'],
    ['Tours & Travels', 'TT'],
    ['X', 'XA'],
    ['  मेरी यात्रा  ', 'AG'],
    ['', 'AG'],
  ])('%s becomes %s', (name, expected) => {
    expect(makeCodePrefix(name)).toBe(expected);
  });
});
