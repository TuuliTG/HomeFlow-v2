import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import { fakeAuthBackend } from '@/test/fakeAuthApi';
import { fakeFavouritesBackend } from '@/test/fakeFavouritesApi';
import { fakeGoalsBackend } from '@/test/fakeGoalsApi';
import { fakeHouseholdBackend } from '@/test/fakeHouseholdApi';
import { fakeImagesBackend } from '@/test/fakeImagesApi';
import { fakeNewsBackend } from '@/test/fakeNewsApi';
import { pickupReminders } from '@/test/fakePickupReminders';
import { fakeRequestsBackend } from '@/test/fakeRequestsApi';
import { fakeSchedulesBackend } from '@/test/fakeSchedulesApi';
import { fakeTasksBackend } from '@/test/fakeTasksBackend';

// Unit tests never reach Supabase: the feature apis are replaced by in-memory fakes.
vi.mock('@/features/auth/api', () => import('@/test/fakeAuthApi'));
vi.mock('@/features/household/api', () => import('@/test/fakeHouseholdApi'));
vi.mock('@/features/news/api', () => import('@/test/fakeNewsApi'));
vi.mock('@/features/rewards/api', () => import('@/test/fakeGoalsApi'));
vi.mock('@/features/statistics/api', () => import('@/test/fakeStatisticsApi'));
vi.mock('@/features/tasks/api', () => import('@/test/fakeTasksApi'));
vi.mock('@/features/tasks/completedTasksApi', () => import('@/test/fakeCompletedTasksApi'));
vi.mock('@/features/tasks/favouritesApi', () => import('@/test/fakeFavouritesApi'));
vi.mock('@/features/tasks/helpersApi', () => import('@/test/fakeHelpersApi'));
vi.mock('@/features/tasks/imagesApi', () => import('@/test/fakeImagesApi'));
vi.mock('@/features/tasks/labelsApi', () => import('@/test/fakeLabelsApi'));
vi.mock('@/features/tasks/liveApi', () => import('@/test/fakeLiveApi'));
vi.mock('@/features/tasks/membershipApi', () => import('@/test/fakeMembershipApi'));
vi.mock('@/features/tasks/pointsApi', () => import('@/test/fakePointsApi'));
vi.mock('@/features/tasks/remindersApi', () => import('@/test/fakeRemindersApi'));
vi.mock('@/features/tasks/requestsApi', () => import('@/test/fakeRequestsApi'));
vi.mock('@/features/tasks/schedulesApi', () => import('@/test/fakeSchedulesApi'));
vi.mock('@/features/tasks/suggestionsApi', () => import('@/test/fakeSuggestionsApi'));
// jsdom has no service worker; tests that need a new version waiting mock this hook themselves.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: vi.fn(() => ({
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  })),
}));

// jsdom has no matchMedia; behave like a browser tab where no media query matches.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({ matches: false, media: query }),
});

// jsdom's <dialog> can't open as a modal; browsers also make the page behind it inert and close it on Escape.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.open = false;
};

// jsdom doesn't lay pages out, so it has no scrolling; every browser HomeFlow supports does.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
  localStorage.clear();
  fakeAuthBackend.reset();
  fakeHouseholdBackend.reset();
  fakeTasksBackend.reset();
  pickupReminders.clear();
  fakeFavouritesBackend.reset();
  fakeSchedulesBackend.reset();
  fakeRequestsBackend.reset();
  fakeImagesBackend.reset();
  fakeGoalsBackend.reset();
  fakeNewsBackend.reset();
});
