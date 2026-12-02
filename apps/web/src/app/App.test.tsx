import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from './App';

it('renders app title', () => {
  render(<App />);
  expect(screen.getByText(/Family Clock|Семейные часы/)).toBeInTheDocument();
});
