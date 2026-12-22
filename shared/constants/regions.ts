export type RegionCode =
  | 'QR'
  | 'AN'
  | 'BU'
  | 'FA'
  | 'JI'
  | 'XO'
  | 'NA'
  | 'NV'
  | 'QA'
  | 'SA'
  | 'SI'
  | 'SU'
  | 'TO'
  | 'TS';

export interface RegionInfo {
  code: RegionCode;
  spssCode: number;
  nameUz: string;
  shortNameUz: string;
  centerLat: number;
  centerLng: number;
}

export const UZBEKISTAN_REGIONS: readonly RegionInfo[] = [
  { code: 'QR', spssCode: 1, nameUz: "Qoraqalpog'iston Respublikasi", shortNameUz: "Qoraqalpog'iston", centerLat: 43.7683, centerLng: 59.0214 },
  { code: 'AN', spssCode: 2, nameUz: 'Andijon viloyati', shortNameUz: 'Andijon', centerLat: 40.7821, centerLng: 72.3442 },
  { code: 'BU', spssCode: 3, nameUz: 'Buxoro viloyati', shortNameUz: 'Buxoro', centerLat: 40.125, centerLng: 63.6117 },
  { code: 'FA', spssCode: 4, nameUz: "Farg'ona viloyati", shortNameUz: "Farg'ona", centerLat: 40.3864, centerLng: 71.7864 },
  { code: 'JI', spssCode: 5, nameUz: 'Jizzax viloyati', shortNameUz: 'Jizzax', centerLat: 40.1158, centerLng: 67.8422 },
  { code: 'XO', spssCode: 6, nameUz: 'Xorazm viloyati', shortNameUz: 'Xorazm', centerLat: 41.3565, centerLng: 60.8567 },
  { code: 'NA', spssCode: 7, nameUz: 'Namangan viloyati', shortNameUz: 'Namangan', centerLat: 41.0011, centerLng: 71.6726 },
  { code: 'NV', spssCode: 8, nameUz: 'Navoiy viloyati', shortNameUz: 'Navoiy', centerLat: 41.6987, centerLng: 64.5887 },
  { code: 'QA', spssCode: 9, nameUz: 'Qashqadaryo viloyati', shortNameUz: 'Qashqadaryo', centerLat: 38.8986, centerLng: 66.0464 },
  { code: 'SA', spssCode: 10, nameUz: 'Samarqand viloyati', shortNameUz: 'Samarqand', centerLat: 39.6542, centerLng: 66.9597 },
  { code: 'SI', spssCode: 11, nameUz: 'Sirdaryo viloyati', shortNameUz: 'Sirdaryo', centerLat: 40.4973, centerLng: 68.7155 },
  { code: 'SU', spssCode: 12, nameUz: 'Surxondaryo viloyati', shortNameUz: 'Surxondaryo', centerLat: 37.9409, centerLng: 67.5709 },
  { code: 'TO', spssCode: 13, nameUz: 'Toshkent viloyati', shortNameUz: 'Toshkent vil.', centerLat: 41.1167, centerLng: 69.75 },
  { code: 'TS', spssCode: 14, nameUz: 'Toshkent shahri', shortNameUz: 'Toshkent sh.', centerLat: 41.2995, centerLng: 69.2401 },
] as const;

export const REGION_BY_CODE = new Map<RegionCode, RegionInfo>(
  UZBEKISTAN_REGIONS.map((r) => [r.code, r]),
);

export type AgeGroupCode = '15-18' | '19-25' | '26-35' | '36-45' | '46-60' | '60+';

export interface AgeGroupInfo {
  code: AgeGroupCode;
  spssCode: number;
  labelUz: string;
  minAge: number;
  maxAge: number | null;
}

export const AGE_GROUPS: readonly AgeGroupInfo[] = [
  { code: '15-18', spssCode: 1, labelUz: '15–18 yosh', minAge: 15, maxAge: 18 },
  { code: '19-25', spssCode: 2, labelUz: '19–25 yosh', minAge: 19, maxAge: 25 },
  { code: '26-35', spssCode: 3, labelUz: '26–35 yosh', minAge: 26, maxAge: 35 },
  { code: '36-45', spssCode: 4, labelUz: '36–45 yosh', minAge: 36, maxAge: 45 },
  { code: '46-60', spssCode: 5, labelUz: '46–60 yosh', minAge: 46, maxAge: 60 },
  { code: '60+', spssCode: 6, labelUz: '60+ yosh', minAge: 61, maxAge: null },
] as const;

export function resolveAgeGroup(age: number): AgeGroupInfo {
  if (age <= 18) return AGE_GROUPS[0];
  if (age <= 25) return AGE_GROUPS[1];
  if (age <= 35) return AGE_GROUPS[2];
  if (age <= 45) return AGE_GROUPS[3];
  if (age <= 60) return AGE_GROUPS[4];
  return AGE_GROUPS[5];
}

export type SexValue = 'male' | 'female' | 'prefer_not_to_say';

export interface SexInfo {
  value: SexValue;
  spssCode: number;
  labelUz: string;
}

export const SEX_OPTIONS: readonly SexInfo[] = [
  { value: 'male', spssCode: 1, labelUz: 'Erkak' },
  { value: 'female', spssCode: 2, labelUz: 'Ayol' },
  { value: 'prefer_not_to_say', spssCode: 9, labelUz: 'Aytishni xohlamayman' },
] as const;

export const SEX_BY_VALUE = new Map<SexValue, SexInfo>(
  SEX_OPTIONS.map((s) => [s.value, s]),
);
