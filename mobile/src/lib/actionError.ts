// Why something you did to a title was not saved, in one sentence.

import { ApiError } from '~/lib/api';
import { t } from '~/lib/i18n/core';
import { TraktAuthError, traktSignInMessage } from '~/lib/trakt';

export function saveErrorText(e: unknown): string {
  return e instanceof TraktAuthError ? traktSignInMessage(e, t('You can do that on the You tab.'))
    : e instanceof ApiError && e.code === 'offline' ? t('No connection. Nothing was changed.')
    : e instanceof ApiError && e.code === 'budget-exhausted' ? t('Fandex cannot save more changes until tomorrow.')
    : e instanceof ApiError ? t('Fandex could not save that. Nothing was changed.')
    : e instanceof Error ? e.message : t('That did not work. Nothing was changed.');
}
