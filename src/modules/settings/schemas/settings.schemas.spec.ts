import { createSectorRuleSchema, previewSectorSchema, updatePointsSettingsSchema, updateSectorRuleSchema } from './settings.schemas.js';

const rate = { points_per_kg: 12, unit_weight_kg: 0.025 };
const rates = [{ material: 'PET', ...rate }, { material: 'ALUMINUM', ...rate }, { material: 'CARDBOARD', ...rate }];
const valid = { rates, rain_bonus_multiplier: 1.1, redemption_ttl_days: 30 };
const withRate = (i: number, over: object) => rates.map((r, j) => (j === i ? { ...r, ...over } : r));

describe('settings schemas', () => {
  it('accepts valid points settings', () => expect(updatePointsSettingsSchema.safeParse(valid).success).toBe(true));

  it.each([
    ['multiplier below 1', { ...valid, rain_bonus_multiplier: 0.9 }],
    ['multiplier above 3', { ...valid, rain_bonus_multiplier: 3.1 }],
    ['ttl 0', { ...valid, redemption_ttl_days: 0 }],
    ['ttl 366', { ...valid, redemption_ttl_days: 366 }],
    ['ttl decimal', { ...valid, redemption_ttl_days: 1.5 }],
    ['negative points', { ...valid, rates: withRate(0, { points_per_kg: -1 }) }],
    ['points above 1000', { ...valid, rates: withRate(0, { points_per_kg: 1001 }) }],
    ['unit weight 0', { ...valid, rates: withRate(1, { unit_weight_kg: 0 }) }],
    ['missing material', { ...valid, rates: rates.slice(0, 2) }],
    ['repeated material', { ...valid, rates: withRate(2, { material: 'PET' }) }],
  ])('rejects %s', (_name, body) => expect(updatePointsSettingsSchema.safeParse(body).success).toBe(false));

  it('rule creation: zone and keyword rules', () => {
    expect(createSectorRuleSchema.parse({ zone: 'SUR', keyword: '  Tumbaco ' }).keyword).toBe('Tumbaco');
    expect(createSectorRuleSchema.safeParse({ zone: 'OESTE', keyword: 'xx' }).success).toBe(false);
    expect(createSectorRuleSchema.safeParse({ zone: 'SUR', keyword: 'x' }).success).toBe(false);
  });

  it('rule update needs at least one field', () => {
    expect(updateSectorRuleSchema.safeParse({}).success).toBe(false);
    expect(updateSectorRuleSchema.safeParse({ enabled: false }).success).toBe(true);
  });

  it('preview caps the sector length', () => {
    expect(previewSectorSchema.safeParse({ sector: 'x'.repeat(201) }).success).toBe(false);
  });
});
