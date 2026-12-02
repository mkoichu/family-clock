import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Component tests never talk to real Firebase; individual tests mock the SDK calls they need.
vi.mock('../lib/firebase', () => ({ app: {}, auth: {}, db: {}, rtdb: {}, functions: {} }));

afterEach(cleanup);
