// What the grid should show, worked out from the list of albums: sorting, the Lists and Show filters, search, the
// "Not rated yet" divider, and the URL. Nothing here touches the page.
import type { Album } from './albums';
import { plain } from './util';

export const SORTS = ['random', 'artist', 'name', 'year', 'length', 'rating'] as const;
export type Sort = (typeof SORTS)[number];
export const FILTERS = ['all', 'rated', 'unrated', 'favourite'] as const;
export type Filter = (typeof FILTERS)[number];
/** What the Lists picker offers. "mercury" is every shortlisted album, the winners included. */
export const LISTS = ['1001albums', 'mercury', 'mercury-winners'] as const;
export type List = (typeof LISTS)[number];

/** What the bar is set to. `lists` are the ones ticked; `search` is the text as typed. */
export interface View { sort: Sort; ascending: boolean; lists: List[]; filter: Filter; search: string }

/* ---------- Sorting ---------- */

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
type Cmp = (a: Album, b: Album) => number;

// Text is compared without leading punctuation ("...And Justice For All") or, for artists, a leading "The ".
// Remembered, because a sort asks for each one many times over and they never change.
const keys = new WeakMap<Album, { artist: string; name: string }>();
function key(a: Album) {
  let k = keys.get(a);
  if (!k) {
    const trim = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '');
    k = { artist: trim(a.artist).replace(/^the\s+/i, ''), name: trim(a.title) };
    keys.set(a, k);
  }
  return k;
}
const byArtist: Cmp = (a, b) => collator.compare(key(a).artist, key(b).artist);
const byName: Cmp = (a, b) => collator.compare(key(a).name, key(b).name);
const byYear: Cmp = (a, b) => (a.year ?? 0) - (b.year ?? 0); // no year sorts as the oldest

// Unrated albums go last whichever way round; favourites lead within each star count, and among the unrated.
const score = (a: Album) => a.rating ? a.rating * 2 + (a.favourite ? 1 : 0) : a.favourite ? -1 : -2;

function compare(sort: Exclude<Sort, 'random'>, ascending: boolean): Cmp {
  const flip = (c: Cmp): Cmp => ascending ? c : (a, b) => c(b, a);
  const inOrder = (...by: Cmp[]): Cmp => (a, b) => {
    for (const c of by) {
      const d = c(a, b);
      if (d) return d;
    }
    return 0;
  };
  // "Descending" flips the field sorted by, and the artist where that settles ties in length and rating.
  const artist = inOrder(flip(byArtist), byYear, byName);
  switch (sort) {
    case 'artist': return artist;
    case 'name': return inOrder(flip(byName), byArtist);
    case 'year': return inOrder(flip(byYear), byArtist, byName);
    // Albums without a known length always go last.
    case 'length': return inOrder(
      (a, b) => +!a.durationMs - +!b.durationMs,
      flip((a, b) => (a.durationMs ?? 0) - (b.durationMs ?? 0)),
      artist,
    );
    // Highest first is "ascending" here: it's the first of the two order buttons.
    case 'rating': return inOrder(
      (a, b) => +!a.rating - +!b.rating,
      (a, b) => a.rating ? flip((x, y) => score(y) - score(x))(a, b) : score(b) - score(a),
      artist,
    );
  }
}

function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The albums in the view's order, as a new list. */
export const arrange = (albums: Album[], { sort, ascending }: Pick<View, 'sort' | 'ascending'>) =>
  sort === 'random' ? shuffle(albums.slice()) : albums.slice().sort(compare(sort, ascending));

/* ---------- The Lists and Show filters, and search ---------- */

/** The words of a search, ignoring case, accents and punctuation. */
export const terms = (search: string) => plain(search).split(' ').filter(Boolean);

const hay = new WeakMap<Album, string>();
function haystack(a: Album) {
  let s = hay.get(a);
  if (s === undefined) {
    s = plain(`${a.title} ${a.artist}`);
    hay.set(a, s);
  }
  return s;
}

/** Every list is ticked: the default, which lets every album through. */
export const allLists = (lists: List[]) => LISTS.every(l => lists.includes(l));
const isOn = (a: Album, list: List) => list === 'mercury-winners'
  ? a.lists.some(l => l.list === 'mercury' && l.winner)
  : a.lists.some(l => l.list === list);

/** The albums on any of the ticked lists that the Show filter and search let through. */
export function select(albums: Album[], { lists, filter, search }: Pick<View, 'lists' | 'filter' | 'search'>) {
  const words = terms(search);
  const every = allLists(lists);
  return albums.filter(a => {
    if (!every && !lists.some(l => isOn(a, l))) return false;
    if (filter === 'rated' && !a.rating) return false;
    if (filter === 'unrated' && a.rating) return false;
    if (filter === 'favourite' && !a.favourite) return false;
    return words.every(t => haystack(a).includes(t));
  });
}

/** Sorted by rating, a labelled row marks where the unrated albums start. */
export interface Divider { before: Album; text: string }
/** The divider for these albums (shown, in order), or null when they're all rated or all unrated. */
export function divide(shown: Album[], sort: Sort): Divider | null {
  if (sort !== 'rating') return null;
  const unrated = shown.filter(a => !a.rating);
  if (!unrated.length || unrated.length === shown.length) return null;
  return { before: unrated[0], text: `Not rated yet · ${unrated.length}` };
}

/* ---------- The URL: ?sort=…&order=…&list=…&show=…&q=… ---------- */

export function readView(query: string): View {
  const p = new URLSearchParams(query);
  return {
    sort: SORTS.find(s => s === p.get('sort')) ?? 'random',
    ascending: p.get('order') !== 'desc',
    // No ?list= ticks every list; otherwise just the ones it names.
    lists: LISTS.filter(l => !p.has('list') || p.getAll('list').includes(l)),
    filter: FILTERS.find(f => f === p.get('show')) ?? 'all',
    search: p.get('q') || '',
  };
}

/** The query string for a view: empty for the default one, otherwise starting with "?". */
export function writeView({ sort, ascending, lists, filter, search }: View) {
  const p = new URLSearchParams();
  if (sort !== 'random') {
    p.set('sort', sort);
    if (!ascending) p.set('order', 'desc');
  }
  // Left out while every list is ticked; ?list= alone means none are.
  if (!allLists(lists)) for (const l of lists.length ? lists : ['']) p.append('list', l);
  if (filter !== 'all') p.set('show', filter);
  if (search.trim()) p.set('q', search.trim());
  const qs = p.toString();
  return qs && `?${qs}`;
}

/** The hash that opens an album's card: "#album/12-rumours". Only the number counts; the title is for people. */
export function albumHash({ id, title }: Pick<Album, 'id' | 'title'>) {
  const name = encodeURIComponent(plain(title).replaceAll(' ', '-'));
  return `#album/${id}${name && `-${name}`}`;
}
/** The album id in a hash like that, or null. */
export function albumIdIn(hash: string) {
  const m = /^#album\/(\d+)(?:-|$)/.exec(hash);
  return m ? Number(m[1]) : null;
}
