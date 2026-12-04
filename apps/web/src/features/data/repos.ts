import {
  emailSchema,
  familySettingsSchema,
  memberEditSchema,
  placeInputSchema,
  type CreateInviteRequest,
  type InviteRespondRequest,
  type MemberStatus,
  type UsageResult,
} from '@family-clock/shared';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../lib/firebase';

const OPTIONAL_MEMBER_FIELDS = ['email', 'phone', 'avatar', 'color', 'home', 'work', 'places'] as const;

/** Firestore rejects `undefined`; drop those keys. */
const defined = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** All writes validate with the shared schemas first, so bad input never reaches the server. */
export const membersRepo = {
  /** Saves the full editor form; optional fields left empty are removed. */
  async update(id: string, form: unknown) {
    const data = memberEditSchema.parse(form);
    const patch: Record<string, unknown> = { name: data.name };
    for (const k of OPTIONAL_MEMBER_FIELDS) patch[k] = data[k] ?? deleteField();
    await updateDoc(doc(db, 'members', id), patch);
  },
  remove: (id: string) => deleteDoc(doc(db, 'members', id)),
};

export const placesRepo = {
  async create(input: unknown) {
    return (await addDoc(collection(db, 'places'), defined(placeInputSchema.parse(input)))).id;
  },
  async update(id: string, input: unknown) {
    await setDoc(doc(db, 'places', id), defined(placeInputSchema.parse(input)));
  },
  remove: (id: string) => deleteDoc(doc(db, 'places', id)),
};

export const settingsRepo = {
  /** One radius for home, work and every place, shared by the whole family. */
  async setPlaceRadius(placeRadiusM: number) {
    await setDoc(doc(db, 'settings', 'family'), familySettingsSchema.parse({ placeRadiusM }));
  },
};

export const usageApi = {
  /** Admin only: the last 30 days of usage of every paid service. */
  async get() {
    return (await httpsCallable<object, UsageResult>(functions, 'usage')({})).data;
  },
};

export const viewersRepo = {
  async add(email: string) {
    await setDoc(doc(db, 'viewers', emailSchema.parse(email)), {
      role: 'viewer',
      addedAt: serverTimestamp(),
    });
  },
  remove: (email: string) => deleteDoc(doc(db, 'viewers', email)),
};

export const invitesApi = {
  async create(req: CreateInviteRequest) {
    return (
      await httpsCallable<CreateInviteRequest, { memberId: string; token: string }>(
        functions,
        'createInvite',
      )(req)
    ).data;
  },
  async respond(req: InviteRespondRequest) {
    return (
      await httpsCallable<InviteRespondRequest, { name: string; status: MemberStatus; lastSeen?: number }>(
        functions,
        'respondInvite',
      )(req)
    ).data;
  },
};
