import { onRequest } from 'firebase-functions/https';

// Placeholder until the OwnTracks ingest lands (Task 5).
export const owntracks = onRequest((_req, res) => {
  res.status(501).json([]);
});
