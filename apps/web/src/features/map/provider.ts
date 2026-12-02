/** 'stub' renders a fake map and geocoder (tests, local dev without a key); anything else uses Google. */
export const MAP_PROVIDER: 'google' | 'stub' =
  import.meta.env.VITE_MAP_PROVIDER === 'stub' ? 'stub' : 'google';
