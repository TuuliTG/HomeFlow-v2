import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { createMemoryRouter, Link, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useRememberedScroll } from '@/app/useRememberedScroll';

/** How far the box can scroll: jsdom lays nothing out, so the tests say how tall the content is. */
let maxScroll = 1000;
let resized: (() => void) | undefined;

function Shell() {
  const scroller = useRef<HTMLDivElement>(null);
  useRememberedScroll(scroller);
  return (
    <div ref={scroller} data-testid="scroller" style={{ overflowY: 'auto' }}>
      <nav>
        <Link to="/">Tasks</Link>
        <Link to="/me">Me</Link>
        <Link to="/tasks/1/edit">Edit</Link>
      </nav>
      <Outlet />
    </div>
  );
}

function renderShell() {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: ['/', '/me', '/tasks/1/edit'].map((path) => ({ path, element: <p>{path}</p> })),
      },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
  const scroller = screen.getByTestId('scroller');
  let top = 0;
  Object.defineProperty(scroller, 'scrollTop', {
    get: () => top,
    set: (value: number) => {
      top = Math.max(0, Math.min(value, maxScroll));
    },
  });
  return {
    scroller,
    navigate: (to: string) => act(() => router.navigate(to)),
    scrollTo: (value: number) => {
      scroller.scrollTop = value;
      fireEvent.scroll(scroller);
    },
  };
}

describe('useRememberedScroll', () => {
  beforeEach(() => {
    maxScroll = 1000;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe = vi.fn();
        disconnect() {
          resized = undefined;
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resized = undefined;
  });

  it('opens a task list where the user left it, after editing a task', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    scrollTo(600);

    await navigate('/tasks/1/edit');
    expect(scroller.scrollTop).toBe(0);
    await navigate('/');

    expect(scroller.scrollTop).toBe(600);
  });

  it('keeps each list its own place', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    scrollTo(600);
    await navigate('/me');
    expect(scroller.scrollTop).toBe(0);
    scrollTo(200);

    await navigate('/');
    expect(scroller.scrollTop).toBe(600);
    await navigate('/me');
    expect(scroller.scrollTop).toBe(200);
  });

  it('opens other pages at the top, each time', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    await navigate('/tasks/1/edit');
    scrollTo(300);
    await navigate('/');

    await navigate('/tasks/1/edit');

    expect(scroller.scrollTop).toBe(0);
  });

  it('scrolls back once the list has grown tall enough', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    scrollTo(600);
    await navigate('/tasks/1/edit');

    maxScroll = 100;
    await navigate('/');
    expect(scroller.scrollTop).toBe(100);
    maxScroll = 1000;
    resized?.();

    expect(scroller.scrollTop).toBe(600);
  });

  it('stops scrolling back once the user scrolls', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    scrollTo(600);
    await navigate('/tasks/1/edit');

    maxScroll = 100;
    await navigate('/');
    fireEvent.touchStart(window);

    expect(resized).toBeUndefined();
    expect(scroller.scrollTop).toBe(100);
  });

  it('keeps the place it could not get back to, for next time', async () => {
    const { scroller, navigate, scrollTo } = renderShell();
    scrollTo(600);
    await navigate('/tasks/1/edit');

    maxScroll = 100;
    await navigate('/');
    fireEvent.scroll(scroller);
    fireEvent.touchStart(window);
    await navigate('/tasks/1/edit');
    maxScroll = 1000;
    await navigate('/');

    expect(scroller.scrollTop).toBe(600);
  });
});
