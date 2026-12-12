import { describe, expect, it } from 'vitest';
import { tagTitle } from '~/lib/tagLabel';

describe('tagTitle', () => {
  it('raises the first letter of each word', () => {
    expect(tagTitle('near future')).toBe('Near Future');
    expect(tagTitle('dystopia')).toBe('Dystopia');
    expect(tagTitle('space battle')).toBe('Space Battle');
  });

  it('keeps small words small, except in front', () => {
    expect(tagTitle('based on novel or book')).toBe('Based on Novel or Book');
    expect(tagTitle('coming of age')).toBe('Coming of Age');
    expect(tagTitle('the end of the world')).toBe('The End of the World');
    expect(tagTitle('coming-of-age')).toBe('Coming-of-Age');
  });

  it('writes known short forms in capitals', () => {
    expect(tagTitle('world war ii')).toBe('World War II');
    expect(tagTitle('World War Ii')).toBe('World War II');
    expect(tagTitle('mcu')).toBe('MCU');
    expect(tagTitle('lgbt')).toBe('LGBT');
    expect(tagTitle('3d platformer')).toBe('3D Platformer');
    expect(tagTitle('artificial intelligence (a.i.)')).toBe('Artificial Intelligence (A.I.)');
    expect(tagTitle('u.s. army')).toBe('U.S. Army');
  });

  it('leaves what a provider capitalised as it was', () => {
    for (const s of ['Science Fiction', 'Sci-Fi', 'Dark & Gritty', 'Post Apocalyptic Future', 'McCarthyism', 'iPhone era']) {
      expect(tagTitle(tagTitle(s))).toBe(tagTitle(s));
    }
    expect(tagTitle('Science Fiction')).toBe('Science Fiction');
    expect(tagTitle('McCarthyism')).toBe('McCarthyism');
  });

  it('leaves numbers and brackets alone', () => {
    expect(tagTitle('1980s')).toBe('1980s');
    expect(tagTitle('19th century')).toBe('19th Century');
    expect(tagTitle('heist (crime)')).toBe('Heist (Crime)');
    expect(tagTitle('')).toBe('');
  });
});
