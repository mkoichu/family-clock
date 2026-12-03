import { FUNCTIONS_REGION } from '@family-clock/shared';
import { setGlobalOptions } from 'firebase-functions/v2';

// Imported first by index.ts so every function below is defined with these options.
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 5 });
