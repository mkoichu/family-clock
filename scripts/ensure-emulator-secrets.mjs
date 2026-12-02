// Creates functions/.secret.local with MAPS_SERVER_KEY=disabled so the Functions emulator
// does not try to reach Google Secret Manager. The value 'disabled' makes enrichment a no-op locally.
// Put a real key here only for local manual testing; the file is gitignored.
import { existsSync, writeFileSync } from 'node:fs';

const file = new URL('../functions/.secret.local', import.meta.url);
if (!existsSync(file)) writeFileSync(file, 'MAPS_SERVER_KEY=disabled\n');
