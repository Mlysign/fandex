// What a poster card needs to know, and what its two buttons do.
//
// The site's card (src/components/cardItem.ts, useQuickActions.ts) asked the
// server about each title. Here your rows are on the device, so a whole grid's
// state is one query, and an action goes through the same write path as the
// item page (lib/itemActions.ts): Trakt, then the Worker, then the device.

import { useRouter } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type MediaType } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import type { CatalogRow } from '~/lib/db';
import type { ScoreBand, ScoreFacet } from '~/lib/fandexScore';
import type { RecLevel } from '~/lib/recommend';
import type { CardPart } from '~/lib/seriesParts';
import { providerLinks } from '~/lib/titleIdentity';
import { rateItem, setWishlist, type ActionTarget } from '~/lib/itemActions';
import { askForReviewOnce } from '~/lib/ratePrompt';
import { TraktAuthError, traktSignInMessage } from '~/lib/trakt';
import { t } from '~/lib/i18n/core';

/**
 * What a card shows of your score: the number, the band it falls in (2026-10-27), and since
 * 0.3.69 how strongly Fandex recommends the title, which shapes and colours the seal the
 * number sits in. `level` is absent while the labels are still being worked out, and on a
 * card scored from less than the title's full facets.
 */
export interface CardMatch { score: number; band: ScoreBand; level?: RecLevel | null }

/** One title on a card. Either a catalog row (`id`) or a provider's title nobody holds yet (`source` + `sourceId`). */

export interface CardItem {
  /** The key in a list. A catalog id, or `source:type:sourceId`. */
  key: string;
  id: string | null;
  source?: string;
  sourceId?: string;
  /** A held title's provider ids, `source:sourceId`: what matches it to a provider's card (lib/titleIdentity.ts). */
  links?: string[];
  type: MediaType;
  title: string;
  slug?: string | null;
  /** The date in the device's country, for a title the device holds (lib/localDates.ts). */
  releaseDate: string | null;
  /** The worldwide date of a title the device holds (`catalog.world_date`): what a provider's date is matched against (lib/titleIdentity.ts). */
  worldDate?: string | null;
  posterUrl: string | null;
  /** The crowd's rating, 0 to 100. */
  communityScore: number | null;
  communityVotes?: number;
  /** A score worked out for this card alone, from less than the full title: Home's recommendations. Ranks; the card shows `match`. */
  fandexScore?: number | null;
  /** The number and band behind `fandexScore`, for a card the device cannot score from its catalog copy. */
  match?: CardMatch | null;
  /** On a person's or a studio's page: the part they had in this title ("Director · as Tony Stark", "Author"). */
  role?: string | null;
  /** The same, as the catalog's role keys (`director`, `cast`, `publisher`): what a score can be estimated from for a title nobody holds. */
  roles?: string[];
  /** A provider card's genres (a book's subjects, IGDB's genres and themes, TMDB's genres): the rest of what that estimate reads. */
  genres?: string[];
  /**
   * Fandex's raw facets for a title it holds that the device's catalog copy lacks (not in the
   * pool), from the lookup (lib/homeFeed.ts `attachFacets`): the card is scored from these as its
   * page is. Genres alone score nothing, since genres weigh 0 (2026-10-27).
   */
  heldFacets?: ScoreFacet[];
  /** A DLC, bundle, mod, season or pack (IGDB's game_type): ranked last in search, kept out of rails. */
  addon?: boolean;
  /** A later season of a show you are caught up on (lib/seasonPremieres.ts): the card is the season's premiere, not the show. */
  season?: number;
  /** In a franchise's rail or on its page: which part of its series this is (lib/seriesParts.ts). Printed in the type chip. */
  part?: CardPart;
}

/**
 * A new season as a card: the show's catalog row, dated the day the season
 * starts, with the season's poster, keyed apart from the show (`{id}#s{n}`)
 * and labelled "Season n". The calendar and Home's rails draw the same card.
 */
export function premiereCard(r: CatalogRow & { season: number }): CardItem & { genres: string[] } {
  return { ...cardFromCatalog(r), key: `${r.id}#s${r.season}`, role: t('Season {season}', { season: r.season }), season: r.season, genres: [] };
}

export function cardFromCatalog(r: CatalogRow): CardItem {
  return {
    key: r.id, id: r.id, type: r.type, title: r.title, slug: r.slug, releaseDate: r.release_date,
    ...(r.world_date !== undefined ? { worldDate: r.world_date } : {}),
    posterUrl: r.poster_url, communityScore: r.community_score, communityVotes: r.community_votes,
    ...(r.addon ? { addon: true } : {}),
    ...(r.links ? { links: providerLinks(r.links) } : {}),
  };
}

// Moved to a leaf so a server render can use them without this module's router and database.
export { cardHref, itemHref } from '~/lib/cardHref';

export interface CardState { rating: number | null; wishlisted: boolean; inLibrary: boolean }

const NOTHING: CardState = { rating: null, wishlisted: false, inLibrary: false };

/**
 * The catalog id a provider card (`id: null`, keyed `source:type:sourceId`) was
 * resolved to by an action taken on it in this run of the app. Your row is
 * written under that id at once, but the card keeps `id: null` until the
 * catalog sync brings the title to the device, which can take minutes: without
 * this its bookmark stayed empty after a wishlist add from search (2026-12-11).
 * A catalog id is the same for everybody, so nothing here is the account's.
 */
const resolvedIds = new Map<string, string>();

/** The id a card's state is read under: its own, or the one an action resolved it to. */
export function cardStateId(item: Pick<CardItem, 'id' | 'key'>): string | null {
  return item.id ?? resolvedIds.get(item.key) ?? null;
}

/**
 * Your state for a set of titles: one query, re-run when your rows change.
 * Ask it with the card (`stateOf(item)`), not `item.id`: a provider card has
 * no id until the catalog sync brings it, and its state lives under the id an
 * action resolved it to.
 */
export type CardStateOf = (ref: string | null | Pick<CardItem, 'id' | 'key'>) => CardState;

export function useCardStates(ids: (string | null)[]): CardStateOf {
  const db = useSQLiteContext();
  const auth = useAuth();
  const [states, setStates] = useState<Map<string, CardState>>(new Map());
  // Read at render: an action fills `resolvedIds` before it bumps rowsRevision,
  // and that bump is what renders this again.
  const key = [...ids.filter(Boolean), ...resolvedIds.values()].join(',');
  useEffect(() => {
    let live = true;
    if (auth.status !== 'signedIn' || !key) {
      setStates(new Map());
      return;
    }
    void readStates(db, key.split(',')).then((m) => { if (live) setStates(m); });
    return () => { live = false; };
  }, [db, key, auth.status, auth.rowsRevision]);
  return useCallback((ref) => {
    const id = ref == null || typeof ref === 'string' ? ref : cardStateId(ref);
    return id ? states.get(id) ?? NOTHING : NOTHING;
  }, [states]);
}

async function readStates(db: SQLiteDatabase, ids: string[]): Promise<Map<string, CardState>> {
  const out = new Map<string, { ratings: number[]; wishlisted: boolean; inLibrary: boolean }>();
  // SQLite caps the parameters of one statement; 500 is far inside it.
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = await db.getAllAsync<{ media_item_id: string; relation: string; rating: number | null }>(
      `SELECT media_item_id, relation, rating FROM item_state WHERE media_item_id IN (${chunk.map(() => '?').join(',')})`,
      chunk,
    );
    for (const r of rows) {
      const s = out.get(r.media_item_id) ?? { ratings: [], wishlisted: false, inLibrary: false };
      if (r.relation === 'wishlist') s.wishlisted = true;
      if (r.relation === 'library') {
        s.inLibrary = true;
        if (r.rating != null && r.rating > 0) s.ratings.push(r.rating);
      }
      out.set(r.media_item_id, s);
    }
  }
  // The rating shown is the average across the providers that hold one, as on the item page.
  return new Map([...out].map(([id, s]) => [id, {
    wishlisted: s.wishlisted, inLibrary: s.inLibrary,
    rating: s.ratings.length ? Math.round((s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length) * 10) / 10 : null,
  }]));
}

/** The target a write needs: the title's id and the provider ids it is known by. */
async function targetFor(db: SQLiteDatabase, item: CardItem): Promise<ActionTarget> {
  // A provider card acted on before is not resolved a second time (a second tap undoes the first).
  const known = cardStateId(item);
  if (known) {
    const row = await db.getFirstAsync<{ vector: string }>('SELECT vector FROM catalog WHERE id = ?', [known]);
    if (row) {
      const sources = (JSON.parse(row.vector) as { sources?: ActionTarget['sources'] }).sources ?? [];
      return { id: known, type: item.type, sources };
    }
  }
  // Not on the device: a title nobody had acted on. The Worker finds or fetches it.
  const id = known ?? (await api.resolve(item.source as string, item.type, item.sourceId as string)).id;
  const detail = await api.item(id);
  return { id: detail.id, type: detail.type, sources: detail.vector.sources };
}

export function describeActionError(e: unknown): string {
  return e instanceof TraktAuthError ? traktSignInMessage(e, t('You can do that under You.'))
    : e instanceof ApiError && e.code === 'offline' ? t('No connection. Nothing was changed.')
    : e instanceof ApiError && e.code === 'budget-exhausted' ? t('Fandex cannot save more changes until tomorrow.')
    : e instanceof ApiError ? t('Fandex could not save that. Nothing was changed.')
    : e instanceof Error ? e.message : t('That did not work. Nothing was changed.');
}

/**
 * Rate a title or put it on the wishlist, from a card. Signed out, either one
 * leads to sign-in: the buttons are shown to everybody, as on the site, because
 * a control that disappears reads as a missing feature.
 */
export function useCardActions(onError: (message: string) => void) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const signedIn = auth.status === 'signedIn';

  const run = useCallback((item: CardItem, write: (target: ActionTarget) => Promise<void>) => {
    if (!signedIn) {
      router.push('/profile');
      return;
    }
    setBusy(item.key);
    targetFor(db, item)
      .then((target) => {
        if (!item.id) resolvedIds.set(item.key, target.id);
        return write(target);
      })
      .then(() => {
        auth.rowsChanged();
        // A title that was not in the pool is now: the next catalog check brings it to the device.
        if (!item.id) catalog.sync();
      })
      .catch((e: unknown) => {
        console.warn('card_action_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        onError(describeActionError(e));
      })
      .finally(() => setBusy(null));
  }, [db, auth, catalog, router, signedIn, onError]);

  return {
    signedIn,
    busy,
    rate: useCallback((item: CardItem, rating: number | null) => run(item, (t) => rateItem(db, t, rating).then(() => { if (rating != null) void askForReviewOnce(db); })), [run, db]),
    toggleWishlist: useCallback((item: CardItem, on: boolean) => run(item, (t) => setWishlist(db, t, on)), [run, db]),
  };
}
