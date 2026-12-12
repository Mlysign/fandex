import { describe, expect, it } from 'vitest';
import { isNetworkError } from './network';

describe('isNetworkError', () => {
  it('knows every runtime\'s way of saying the request got no answer', () => {
    // expo/fetch on Android (2026-12-09, Home showed this text raw).
    expect(isNetworkError(new Error('fetch failed: java.net.UnknownHostException: Unable to resolve host "api.themoviedb.org": No address associated with hostname'))).toBe(true);
    expect(isNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('NetworkError when attempting to fetch resource.'))).toBe(true);
  });

  it('leaves an answer that said no alone', () => {
    expect(isNetworkError(new Error('TMDB 404'))).toBe(false);
    expect(isNetworkError('fetch failed')).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
  });
});
