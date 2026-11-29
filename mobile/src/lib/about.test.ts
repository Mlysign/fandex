import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.3.74' } } }));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const { APP_VERSION, feedbackMailto, feedbackOrigin, PROVIDER_NOTICES } = await import('./about');

describe('the feedback mail', () => {
  it('goes to the contact address with the app version in the subject', () => {
    expect(APP_VERSION).toBe('0.3.74');
    expect(feedbackMailto()).toBe('mailto:hello@fandex.org?subject=Fandex%20feedback%20(app%200.3.74)');
  });
  it('says website in a browser, and still works without a version', () => {
    expect(feedbackOrigin('web', '0.3.74')).toBe('website');
    expect(feedbackOrigin('android', '')).toBe('app');
  });
});

describe('the provider notices', () => {
  it("carry TMDB's sentence word for word", () => {
    expect(PROVIDER_NOTICES).toContain('This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.');
  });
  it('name every provider whose data a page shows', () => {
    const all = PROVIDER_NOTICES.join(' ');
    for (const name of ['TMDB', 'JustWatch', 'Trakt', 'IGDB', 'Steam', 'Open Library', 'Hardcover', 'Wikidata']) expect(all).toContain(name);
  });
});
