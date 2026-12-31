// The bar's own workings: the order buttons, the size slider, folding away, and moving the search box
// to the top of a phone's screen while searching. What the sort, filter and search do is in main.ts.
import type { Grid } from './grid';
import { $, el, icon, store } from './util';
import type { Sort, View } from './view';

const header = $('header');
const order = $('#order');
const zoom = $<HTMLInputElement>('#zoom');
const search = $<HTMLInputElement>('#q');
const clear = $('#clear');

/* ---------- Order ---------- */

// The order labels read naturally for each sort.
const words: Record<Exclude<Sort, 'random'>, [string, string]> = {
  artist: ['A–Z', 'Z–A'], name: ['A–Z', 'Z–A'], year: ['Oldest', 'Newest'], rating: ['Highest', 'Lowest'], length: ['Shortest', 'Longest'],
};

export function drawOrder({ sort, ascending }: View) {
  if (sort === 'random') {
    const b = el('button', { type: 'button', className: 'shuffle', title: 'Shuffle again' },
      icon('shuffle', 15), el('span', { textContent: 'Shuffle' }));
    b.dataset.act = 'shuffle';
    order.replaceChildren(b);
    return;
  }
  const [a, d] = words[sort];
  const button = (act: string, label: string, name: string, pressed: boolean) => {
    const b = el('button', { type: 'button', title: label }, icon(name, 14), el('span', { textContent: label }));
    b.dataset.act = act;
    b.setAttribute('aria-pressed', String(pressed));
    return b;
  };
  order.replaceChildren(button('asc', a, 'up', ascending), button('desc', d, 'down', !ascending));
}

/** `pick` puts the albums in the order chosen, or shuffles them again, and draws the buttons to match. */
export function startOrder(pick: (order: 'asc' | 'desc' | 'shuffle') => void) {
  order.addEventListener('click', e => {
    const act = (e.target as Element).closest<HTMLElement>('button')?.dataset.act;
    if (act !== 'asc' && act !== 'desc' && act !== 'shuffle') return;
    pick(act);
    order.querySelector<HTMLElement>(`[data-act="${act}"]`)?.focus(); // the one clicked may have been redrawn
  });
}

/* ---------- Zoom ---------- */

// The slider moves in whole columns: each notch is one column fewer, so every part of it changes the
// grid. It runs from covers ~50px wide down to one across on a phone (three or more on a wide screen,
// where covers top out near 400px). The chosen size is remembered as a cover width, so it carries
// over sensibly when the window is rotated or resized.
export function startZoom(grid: Grid) {
  let wanted = Number(store.get('albums.zoom'));
  if (!Number.isFinite(wanted) || wanted < 20 || wanted > 4000) wanted = 120;
  let most = 0, fewest = 0;
  function setCols(n: number) {
    grid.setCols(n);
    zoom.style.setProperty('--fill', `${+zoom.max ? (+zoom.value / +zoom.max) * 100 : 0}%`);
    zoom.setAttribute('aria-valuetext', `${n} across`);
  }
  function fitZoom() {
    const w = grid.width();
    fewest = Math.max(1, Math.floor(w / 400));
    most = Math.max(fewest + 1, Math.floor(w / 50));
    zoom.min = '0'; zoom.max = String(most - fewest); zoom.step = '1';
    const n = Math.min(most, Math.max(fewest, Math.round(w / wanted) || fewest));
    zoom.value = String(most - n);
    setCols(n);
  }
  fitZoom();
  addEventListener('resize', fitZoom);
  zoom.addEventListener('input', () => {
    const n = most - +zoom.value;
    wanted = Math.round(grid.width() / n);
    setCols(n);
    store.set('albums.zoom', String(wanted));
  });
}

/* ---------- Folding away ---------- */

// The chevron folds the controls away (remembered between visits).
const fold = $('#fold');
function setFolded(on: boolean) {
  header.classList.toggle('folded', on);
  fold.setAttribute('aria-expanded', String(!on));
  fold.title = on ? 'Show controls' : 'Hide controls';
  fold.setAttribute('aria-label', fold.title);
}
/** Bring the bar back if it's folded away. */
export const unfold = () => { if (header.classList.contains('folded')) setFolded(false); };

export function startBar() {
  setFolded(store.get('albums.folded') === '1');
  fold.addEventListener('click', () => {
    const on = !header.classList.contains('folded');
    header.classList.add('slides'); // it slides up when tapped open, but not on page load
    setFolded(on);
    store.set('albums.folded', on ? '1' : '0');
  });
  addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
  // Tell the CSS how tall the bar is, so focused tiles scroll clear of it.
  // Not while searching: the space it leaves under the last row would shrink, and could move the page.
  const barHeight = () => {
    if (!header.classList.contains('typing')) document.documentElement.style.setProperty('--bar-h', `${header.offsetHeight}px`);
  };
  if ('ResizeObserver' in window) new ResizeObserver(barHeight).observe(header); else barHeight();
  clear.addEventListener('mousedown', e => e.preventDefault()); // leave the focus, and so the keyboard, as it was
  clear.addEventListener('click', () => {
    if (document.activeElement === clear) search.focus(); // pressed from the keyboard, and about to go
    search.value = '';
    search.dispatchEvent(new Event('input'));
  });
  raiseSearch();
}

/* ---------- Searching on a phone ---------- */

// On phones the bar is at the bottom, where the on-screen keyboard would cover the search box. While
// searching, show only the box (.typing), at the top of the screen. It doesn't sit on the keyboard, because
// an iPhone home screen app can't be relied on to say how tall that is with its bar of arrows.
const phone = matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 520px)');
function raiseSearch() {
  const vv = window.visualViewport;
  if (!vv) return;
  // iOS scrolls the page to bring a focused field clear of the keyboard, which moving the box
  // does already. Focusing with preventScroll stops that; where it doesn't, put the page back while the
  // keyboard slides up, until the page is touched or something is typed.
  let hold: number | null = null;
  let holdTimer = 0;
  const release = () => { hold = null; clearTimeout(holdTimer); };

  // Whether the box is at the top is only ever changed by open() and close(). It isn't worked out from what has
  // the focus: when the page itself loses it (switching apps, say), the box gets a blur but stays the active element.
  let opened = false;
  let openedAt = 0;
  let closing = 0;
  function open() {
    clearTimeout(closing);
    if (opened || !phone.matches || (vv?.scale ?? 1) >= 1.05) return; // leave a zoomed-in page alone
    opened = true;
    openedAt = performance.now();
    header.classList.add('typing');
    place();
  }
  function close() {
    clearTimeout(closing);
    opened = false;
    header.classList.remove('typing');
    search.blur();
  }

  const box = search.closest('label') as HTMLLabelElement;
  let touched: Touch | null = null;
  box.addEventListener('touchstart', e => { touched = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  box.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    if (!touched || !t || !e.cancelable || opened) return;
    if (Math.hypot(t.clientX - touched.clientX, t.clientY - touched.clientY) > 10) return; // a swipe
    if (clear.contains(e.target as Node)) return;
    e.preventDefault();
    search.blur(); // in case it kept the focus without a keyboard, when focusing it again would do nothing
    open(); // out of the keyboard's way before it comes up
    search.focus({ preventScroll: true });
    if (document.activeElement !== search) close();
  });
  search.addEventListener('focus', () => {
    release();
    hold = window.scrollY;
    holdTimer = window.setTimeout(release, 1000);
  });
  search.addEventListener('blur', release);
  search.addEventListener('input', release);
  addEventListener('touchstart', release, { passive: true });
  const stay = () => { if (hold !== null && Math.abs(vv.pageTop - hold) > 1) window.scrollTo(0, hold); };
  addEventListener('scroll', stay, { passive: true });

  // The keyboard can close without taking the focus with it. Only a change in height tells, as the height itself
  // can be wrong, and only once it has settled: the last keyboard may still be sliding away as this one opens.
  let least = 0, across = 0;
  const keyboardClosed = () => {
    if (window.innerWidth !== across) { across = window.innerWidth; openedAt = performance.now(); } // turned round
    const settling = performance.now() - openedAt < 1000;
    least = settling ? vv.height : Math.min(least, vv.height);
    return vv.scale < 1.05 && vv.height - least > 120; // more than a browser toolbar
  };
  function place() {
    if (!opened || !vv) return;
    if (keyboardClosed()) { close(); return; }
    stay();
    header.style.setProperty('--pan', `${Math.max(0, vv.offsetTop)}px`); // keep the box in view if the screen pans
  }
  vv.addEventListener('resize', place);
  vv.addEventListener('scroll', place);

  search.addEventListener('focus', open);
  $('#done').addEventListener('click', close);
  // Close at once, unless a tap on a cover took the focus: the results move up as the box goes, so let the
  // tap land first.
  let tapped = -Infinity;
  $('#grid').addEventListener('pointerdown', () => { tapped = performance.now(); }, { passive: true });
  search.addEventListener('blur', () => {
    if (!opened) return;
    if (performance.now() - tapped < 500) closing = window.setTimeout(close, 300); else close();
  });
}
