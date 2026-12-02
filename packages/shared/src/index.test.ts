import { expect, it } from 'vitest';
import { SHARED_VERSION } from './index';

it('exports version', () => expect(SHARED_VERSION).toBe('0.1.0'));
