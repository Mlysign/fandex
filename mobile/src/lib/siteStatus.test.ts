import { describe, expect, it } from 'vitest';
import { NORMAL_STATUS, parseSiteStatus } from './siteStatus';

describe('the site status file', () => {
  it('reads the two switches', () => {
    expect(parseSiteStatus({ busy: true, episodeHistory: false })).toEqual({ busy: true, episodeHistory: false });
  });

  it('reads anything it does not understand as the normal state, so the file can only ever ask for less', () => {
    for (const raw of [null, undefined, 'busy', [], {}, { busy: 'yes', episodeHistory: 0 }, { busy: 1 }]) {
      expect(parseSiteStatus(raw)).toEqual(NORMAL_STATUS);
    }
  });
});
