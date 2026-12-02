import { expect, it } from 'vitest';
import * as fns from './index';

it('exports owntracks placeholder', () => expect(typeof fns.owntracks).toBe('function'));
