import type { Location, Member, Place } from '@family-clock/shared';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import '../i18n';
import { FamilyDataContext } from '../features/data/FamilyData';

export const NOW = Date.now();
export const fresh = (lat: number, lng: number, agoMin = 1): Location => ({
  lat,
  lng,
  tst: Math.floor((NOW - agoMin * 60_000) / 1000),
});

export function renderWithFamily(
  ui: ReactElement,
  data: {
    members?: Member[];
    places?: Place[];
    locations?: Record<string, Location>;
    placeRadiusM?: number;
    lastSeen?: Record<string, number>;
  } = {},
) {
  return render(
    <MemoryRouter>
      <FamilyDataContext.Provider
        value={{
          members: data.members ?? [],
          places: data.places ?? [],
          locations: data.locations ?? {},
          ...(data.placeRadiusM && { placeRadiusM: data.placeRadiusM }),
          ...(data.lastSeen && { lastSeen: data.lastSeen }),
          loading: false,
        }}
      >
        {ui}
      </FamilyDataContext.Provider>
    </MemoryRouter>,
  );
}
