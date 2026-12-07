import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { matchPath, useLocation } from 'react-router';

import { paths } from '@/app/paths';

/** The pages tasks are listed and opened from, which keep their place when the user comes back. */
const listPages = [paths.tasks, paths.me, paths.member(':memberId')];

/** How long to wait for a list to grow tall enough (e.g. pictures loading) to scroll back to the same place. */
const RESTORE_FOR_MS = 2000;

/** What the user does to scroll themselves, which stops scrolling back for them. */
const userScrollEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/**
 * Opens a task list where the user left it, e.g. after editing a task, and every other page at the top.
 * `scrollerRef` is the box the pages scroll in on phones; on wider screens it doesn't scroll and the window does.
 * Places are kept per page (not per visit), since saving a task opens its list anew; only until a reload.
 */
export function useRememberedScroll(scrollerRef: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const places = useRef(new Map<string, number>());
  const shownPage = useRef(pathname);
  // While scrolling back, the list may still be too short for its place: what it gets to isn't the user's choice.
  const restoring = useRef(false);

  useEffect(() => {
    const box = scrollerRef.current;
    if (!box) return;
    // Also when the browser moves the old page's place as the next page replaces it: by then that is shown.
    const remember = () => {
      if (restoring.current) return;
      places.current.set(shownPage.current, scrollingElement(box).scrollTop);
    };
    box.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      box.removeEventListener('scroll', remember);
      window.removeEventListener('scroll', remember);
    };
  }, [scrollerRef]);

  useLayoutEffect(() => {
    shownPage.current = pathname;
    const box = scrollerRef.current;
    if (!box) return;
    const scroller = scrollingElement(box);
    const place = isListPage(pathname) ? (places.current.get(pathname) ?? 0) : 0;
    scroller.scrollTop = place;
    if (isAt(scroller, place)) return;
    restoring.current = true;
    return scrollWhenTallEnough(box, place, () => {
      restoring.current = false;
    });
  }, [pathname, scrollerRef]);
}

function isListPage(pathname: string): boolean {
  return listPages.some((pattern) => matchPath(pattern, pathname) !== null);
}

/** Within a pixel, as browsers may scroll to a fraction of one. */
function isAt(scroller: Element, place: number): boolean {
  return scroller.scrollTop >= place - 1;
}

/** The box itself on phones; the page on wider screens, where it lets its content overflow. */
function scrollingElement(box: HTMLElement): Element {
  return getComputedStyle(box).overflowY === 'visible'
    ? (document.scrollingElement ?? document.documentElement)
    : box;
}

/**
 * Scrolls to `place` once the content has grown tall enough, unless the user scrolls first or it takes too long.
 * Calls `onStop` when it stops waiting, and returns how to stop it.
 */
function scrollWhenTallEnough(box: HTMLElement, place: number, onStop: () => void): () => void {
  const scroller = scrollingElement(box);
  const grown = new ResizeObserver(() => {
    scroller.scrollTop = place;
    if (isAt(scroller, place)) stop();
  });
  const timeout = window.setTimeout(stop, RESTORE_FOR_MS);
  function stop() {
    grown.disconnect();
    window.clearTimeout(timeout);
    for (const event of userScrollEvents) window.removeEventListener(event, stop, true);
    onStop();
  }
  for (const child of box.children) grown.observe(child);
  for (const event of userScrollEvents) window.addEventListener(event, stop, true);
  return stop;
}
