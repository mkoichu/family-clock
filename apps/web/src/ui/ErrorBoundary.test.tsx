import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import '../i18n';
import { ErrorBoundary, RELOAD_AFTER_MS } from './ErrorBoundary';

const Boom = (): never => {
  throw new Error('bad member');
};

afterEach(() => vi.useRealTimers());

it('shows a reload card instead of a blank screen, and reloads by itself', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const reload = vi.fn();
  const { unmount } = render(
    <ErrorBoundary reload={reload}>
      <Boom />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('alert')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button'));
  expect(reload).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(RELOAD_AFTER_MS));
  expect(reload).toHaveBeenCalledTimes(2);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('renders its children when nothing throws', () => {
  render(
    <ErrorBoundary reload={() => {}}>
      <p>fine</p>
    </ErrorBoundary>,
  );
  expect(screen.getByText('fine')).toBeInTheDocument();
});
