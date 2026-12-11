import { z } from 'zod';
import { MAX_MEMBER_PLACES, TOKEN_LENGTH } from './constants';

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
/** Form fields send '' for "not set". */
const blankToUndefined = z.literal('').transform(() => undefined);
const imageDataUrl = z.string().startsWith('data:image/').max(140_000);

export const ownTracksLocationSchema = z.looseObject({
  _type: z.literal('location'),
  lat,
  lon: lng,
  tst: z.number().int().positive(),
  acc: z.number().nonnegative().optional(),
  batt: z.number().min(0).max(100).optional(),
  vel: z.number().nonnegative().optional(), // km/h
  cog: z.number().min(0).max(360).optional(), // heading, degrees from north
});

/** Any OwnTracks message: a strictly validated location, or any other `_type` passed through. */
export const ownTracksMessageSchema = z.union([
  ownTracksLocationSchema,
  z.looseObject({ _type: z.string().refine((t) => t !== 'location') }),
]);

export const addressSchema = z.object({ address: z.string().trim().max(200), lat, lng });

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

/** A place's own radius, overriding the family radius in Settings. */
const customRadius = z.number().int().min(30).max(5000).optional();

/** Home or work, with an optional radius of its own. */
const personalAddressSchema = addressSchema.extend({ customRadiusM: customRadius });

export const memberPlaceSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  icon: z.string().min(1).max(16).optional(),
  address: z.string().trim().min(1).max(200),
  lat,
  lng,
  customRadiusM: customRadius,
});

export const memberEditSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: emailSchema.optional().or(blankToUndefined),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{6,20}$/)
    .optional()
    .or(blankToUndefined),
  avatar: imageDataUrl.optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .transform((c) => c.toLowerCase())
    .optional(),
  home: personalAddressSchema.optional(),
  work: personalAddressSchema.optional(),
  places: z.array(memberPlaceSchema).max(MAX_MEMBER_PLACES).optional(),
});
export type MemberEdit = z.infer<typeof memberEditSchema>;

export const placeInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  icon: z.string().min(1).max(16), // code points: a skin-toned family emoji is 15
  address: z.string().trim().max(200).optional(), // as found by the lookup, shown on the places list
  photo: imageDataUrl.optional(),
  lat,
  lng,
  radiusM: z.number().min(30).max(5000).optional(), // legacy: places saved before the family radius
  customRadiusM: customRadius,
});
export type PlaceInput = z.infer<typeof placeInputSchema>;

/** settings/family: choices shared by every viewer. */
export const familySettingsSchema = z.object({ placeRadiusM: z.number().int().min(30).max(5000) });
export type FamilySettings = z.infer<typeof familySettingsSchema>;

export const inviteRespondSchema = z.object({
  memberId: z.string().min(1).max(64),
  token: z.string().length(TOKEN_LENGTH),
  action: z.enum(['info', 'accept', 'decline', 'revoke']),
});
export type InviteRespondRequest = z.infer<typeof inviteRespondSchema>;

export const createInviteSchema = z.union([
  z.object({ name: z.string().trim().min(1).max(60) }),
  z.object({ memberId: z.string().min(1).max(64) }),
]);
export type CreateInviteRequest = z.infer<typeof createInviteSchema>;
