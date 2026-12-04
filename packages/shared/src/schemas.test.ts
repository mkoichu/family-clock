import { describe, expect, it } from 'vitest';
import {
  createInviteSchema,
  emailSchema,
  inviteRespondSchema,
  memberEditSchema,
  ownTracksMessageSchema,
  familySettingsSchema,
  placeInputSchema,
} from './schemas';

describe('ownTracksMessageSchema', () => {
  const loc = { _type: 'location', lat: 32, lon: 34.8, tst: 1_800_000_000, acc: 12, batt: 80, tid: 'an' };

  it('accepts a location and keeps extra fields', () => {
    const r = ownTracksMessageSchema.parse(loc);
    expect(r).toMatchObject({ _type: 'location', lat: 32, lon: 34.8, tid: 'an' });
  });

  it('accepts lwt / transition / waypoint as passthrough', () => {
    for (const t of ['lwt', 'transition', 'waypoint']) {
      expect(ownTracksMessageSchema.safeParse({ _type: t, foo: 1 }).success).toBe(true);
    }
  });

  it('rejects lat 91', () => {
    expect(ownTracksMessageSchema.safeParse({ ...loc, lat: 91 }).success).toBe(false);
  });

  it('rejects lon -181, non-integer tst, negative acc, batt 101', () => {
    for (const bad of [{ lon: -181 }, { tst: 1.5 }, { acc: -1 }, { batt: 101 }]) {
      expect(ownTracksMessageSchema.safeParse({ ...loc, ...bad }).success).toBe(false);
    }
  });

  it('rejects a message without _type', () => {
    expect(ownTracksMessageSchema.safeParse({ lat: 1 }).success).toBe(false);
  });
});

describe('memberEditSchema', () => {
  it('accepts a #rrggbb color and rejects anything else', () => {
    expect(memberEditSchema.parse({ name: 'A', color: '#7A1F2B' }).color).toBe('#7a1f2b');
    expect(memberEditSchema.safeParse({ name: 'A', color: 'red' }).success).toBe(false);
  });

  it('trims name', () => {
    expect(memberEditSchema.parse({ name: '  Аня  ' }).name).toBe('Аня');
  });

  it('rejects empty name', () => {
    expect(memberEditSchema.safeParse({ name: '   ' }).success).toBe(false);
  });

  it('rejects name over 60 chars', () => {
    expect(memberEditSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false);
  });

  it('accepts valid phone and rejects letters', () => {
    expect(memberEditSchema.safeParse({ name: 'A', phone: '+972 (54) 123-4567' }).success).toBe(true);
    expect(memberEditSchema.safeParse({ name: 'A', phone: 'call me' }).success).toBe(false);
  });

  it('accepts up to 10 personal places with a name and an address', () => {
    const place = { id: 'p1', name: ' Спортзал ', address: 'Herzl 1', lat: 32, lng: 34 };
    expect(memberEditSchema.parse({ name: 'A', places: [place] }).places).toEqual([
      { ...place, name: 'Спортзал' },
    ]);
    expect(memberEditSchema.safeParse({ name: 'A', places: Array(11).fill(place) }).success).toBe(false);
    for (const bad of [{ name: ' ' }, { address: '' }, { id: '' }, { lat: 91 }]) {
      expect(memberEditSchema.safeParse({ name: 'A', places: [{ ...place, ...bad }] }).success).toBe(false);
    }
  });

  it('treats empty email/phone as absent', () => {
    const r = memberEditSchema.parse({ name: 'A', email: '', phone: '' });
    expect(r.email).toBeUndefined();
    expect(r.phone).toBeUndefined();
  });

  it('rejects invalid email', () => {
    expect(memberEditSchema.safeParse({ name: 'A', email: 'nope' }).success).toBe(false);
  });

  it('rejects avatar that is not an image data URL or too large', () => {
    expect(memberEditSchema.safeParse({ name: 'A', avatar: 'https://x/y.png' }).success).toBe(false);
    expect(
      memberEditSchema.safeParse({ name: 'A', avatar: 'data:image/webp;base64,' + 'a'.repeat(140_001) })
        .success,
    ).toBe(false);
    expect(memberEditSchema.safeParse({ name: 'A', avatar: 'data:image/webp;base64,AAAA' }).success).toBe(
      true,
    );
  });

  it('validates home address coordinates', () => {
    expect(memberEditSchema.safeParse({ name: 'A', home: { address: 'x', lat: 95, lng: 0 } }).success).toBe(
      false,
    );
    expect(memberEditSchema.safeParse({ name: 'A', home: { address: 'x', lat: 32, lng: 34 } }).success).toBe(
      true,
    );
  });
});

describe('placeInputSchema', () => {
  const ok = { name: 'Beach', icon: '🏖️', lat: 32, lng: 34.7, radiusM: 150 };

  it('accepts a valid place', () => expect(placeInputSchema.safeParse(ok).success).toBe(true));

  it('needs no radius: the family radius in Settings applies to every place', () => {
    const { radiusM: _, ...noRadius } = ok;
    expect(placeInputSchema.safeParse(noRadius).success).toBe(true);
  });

  it('rejects radius outside 30–5000', () => {
    expect(placeInputSchema.safeParse({ ...ok, radiusM: 10 }).success).toBe(false);
    expect(placeInputSchema.safeParse({ ...ok, radiusM: 5001 }).success).toBe(false);
  });

  it('rejects empty name and name over 40', () => {
    expect(placeInputSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false);
    expect(placeInputSchema.safeParse({ ...ok, name: 'x'.repeat(41) }).success).toBe(false);
  });

  it('accepts any emoji from the library, even a skin-toned family', () =>
    expect(placeInputSchema.safeParse({ ...ok, icon: '👨🏻‍👩🏻‍👧🏻‍👦🏻' }).success).toBe(true));
  it('rejects empty icon', () => expect(placeInputSchema.safeParse({ ...ok, icon: '' }).success).toBe(false));
});

describe('emailSchema', () => {
  it('lowercases and trims', () => expect(emailSchema.parse('  Foo@Gmail.com ')).toBe('foo@gmail.com'));
  it('rejects garbage', () => expect(emailSchema.safeParse('foo').success).toBe(false));
});

describe('inviteRespondSchema', () => {
  const token = 'a'.repeat(43);
  it('accepts valid request', () => {
    expect(inviteRespondSchema.safeParse({ memberId: 'm1', token, action: 'accept' }).success).toBe(true);
  });
  it('rejects wrong token length and unknown action', () => {
    expect(inviteRespondSchema.safeParse({ memberId: 'm1', token: 'short', action: 'accept' }).success).toBe(
      false,
    );
    expect(inviteRespondSchema.safeParse({ memberId: 'm1', token, action: 'hack' }).success).toBe(false);
  });
});

describe('createInviteSchema', () => {
  it('accepts a trimmed name or a memberId', () => {
    expect(createInviteSchema.parse({ name: ' Аня ' })).toEqual({ name: 'Аня' });
    expect(createInviteSchema.parse({ memberId: 'm1' })).toEqual({ memberId: 'm1' });
  });
  it('rejects empty name and missing fields', () => {
    expect(createInviteSchema.safeParse({ name: ' ' }).success).toBe(false);
    expect(createInviteSchema.safeParse({}).success).toBe(false);
  });
});

describe('familySettingsSchema', () => {
  it('accepts a whole-metre place radius of 30–5000', () => {
    expect(familySettingsSchema.safeParse({ placeRadiusM: 300 }).success).toBe(true);
    for (const bad of [10, 5001, 150.5, '300']) {
      expect(familySettingsSchema.safeParse({ placeRadiusM: bad }).success).toBe(false);
    }
  });
});
