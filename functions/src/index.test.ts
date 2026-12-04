import { expect, it } from 'vitest';
import * as fns from './index';

it('exports owntracks placeholder', () => expect(typeof fns.owntracks).toBe('function'));

// Renaming or removing an export deletes the deployed function on the next deploy.
it('keeps the deployed function names', () =>
  expect(Object.keys(fns).sort()).toEqual([
    'cleanupDeletedMember',
    'createInvite',
    'onLocationWritten',
    'owntracks',
    'respondInvite',
    'syncViewerMirror',
    'usage',
  ]));
