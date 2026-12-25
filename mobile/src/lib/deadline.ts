// A limit on how long the app waits for an answer it can do without.
//
// `fetch` on the phone has no limit of its own that the app can count on. A
// request that never answered held whatever awaited it for good: the widget's
// tick, and Up next's one run at a time.

/** The answer did not come in time. The work itself is not cancelled; its late answer is dropped. */
export class DeadlineError extends Error {
  constructor(ms: number) {
    super(`No answer within ${ms} ms.`);
    this.name = 'DeadlineError';
  }
}

/** `work`'s answer, or a DeadlineError after `ms`. A failure that comes later than that is swallowed. */
export function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new DeadlineError(ms)), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
