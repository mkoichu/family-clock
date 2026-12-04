/** The permanent admin. Also hardcoded in firestore.rules and database.rules.json. */
export const ADMIN_EMAIL = 'michaelkoichu@gmail.com';
export const MAX_MEMBERS = 30;
/** A member's own places (gym, a friend's flat). Also in firestore.rules. */
export const MAX_MEMBER_PLACES = 10;
/** Length of a member's secret token (32 random bytes, base64url): the invite link and the OwnTracks password. */
export const TOKEN_LENGTH = 43;
/** Where Cloud Functions run: next to the Realtime Database (europe-west1). Also in firebase.json. */
export const FUNCTIONS_REGION = 'europe-west1';
