import { describe, expect, it } from 'vitest';
import uzGeoJson from '@/assets/uzbekistan-regions.json';
import { UZBEKISTAN_REGIONS } from '@shared/constants/regions';

describe('Phase 7 — Uzbekistan 14-region GeoJSON integrity', () => {
  it('contains all 14 Uzbekistan regions matching SPEC region codes', () => {
    expect(uzGeoJson.type).toBe('FeatureCollection');
    expect(uzGeoJson.features).toHaveLength(14);

    const geoCodes = new Set(uzGeoJson.features.map((f) => f.properties.region_code));
    expect(geoCodes.size).toBe(14);

    for (const region of UZBEKISTAN_REGIONS) {
      expect(geoCodes.has(region.code), `Missing GeoJSON polygon for ${region.code}`).toBe(true);
    }
  });
});
