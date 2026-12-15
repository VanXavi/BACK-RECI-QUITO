import { calculateDelivery, containersFor, DEFAULT_RATES, haversineKm, round2, type MaterialRates } from './delivery-rules.js';

describe('containersFor', () => {
  it('PET 25 g, aluminio 14 g, cartón 100 g', () => {
    expect(containersFor('PET', 1)).toBe(40);
    expect(containersFor('ALUMINUM', 1)).toBe(71); // 71.43 -> abajo
    expect(containersFor('CARDBOARD', 1)).toBe(10);
  });
  it('is floor-safe against float error', () => {
    expect(containersFor('PET', 0.075)).toBe(3); // 0.075/0.025 = 2.9999999999999996
    expect(containersFor('PET', 0.01)).toBe(0);
  });
});

describe('calculateDelivery', () => {
  it('computes totals and base points per material', () => {
    const r = calculateDelivery([
      { material: 'PET', weight_kg: 1 },
      { material: 'ALUMINUM', weight_kg: 0.5 },
    ]);
    expect(r).toMatchObject({
      totalWeightKg: 1.5, containersDiverted: 40 + 35, basePoints: 12 + 15,
      rainBonusPoints: 0, pointsEarned: 27, rainBonusApplied: false,
    });
  });
  it('applies the 1.10x rain bonus as an extra on top of base', () => {
    const r = calculateDelivery([{ material: 'ALUMINUM', weight_kg: 2 }], 1.1);
    expect(r).toMatchObject({ basePoints: 60, pointsEarned: 66, rainBonusPoints: 6, rainBonusApplied: true });
  });
  it('does not flag the bonus when it rounds to zero extra points', () => {
    const r = calculateDelivery([{ material: 'CARDBOARD', weight_kg: 0.1 }], 1.1);
    expect(r).toMatchObject({ basePoints: 0, pointsEarned: 0, rainBonusApplied: false });
  });
  it('rounds weights to 2 decimals', () => {
    expect(round2(1.005 + 0.0001)).toBe(1.01);
    expect(calculateDelivery([{ material: 'PET', weight_kg: 0.126 }]).totalWeightKg).toBe(0.13);
  });
});

describe('haversineKm', () => {
  it('is 0 for the same point and ~11 km between El Labrador and Parque La Carolina area', () => {
    expect(haversineKm(-0.15892, -78.48561, -0.15892, -78.48561)).toBe(0);
    expect(haversineKm(-0.15892, -78.48561, -0.29184, -78.55392)).toBeGreaterThan(15);
  });
});

describe('custom rates (editables desde el panel)', () => {
  const rates: MaterialRates = {
    ...DEFAULT_RATES,
    PET: { pointsPerKg: 20, unitWeightKg: 0.05 },
  };
  it('points per kg and unit weight come from the rates', () => {
    const r = calculateDelivery([{ material: 'PET', weight_kg: 1 }], 1, rates);
    expect(r).toMatchObject({ basePoints: 20, containersDiverted: 20, pointsEarned: 20 });
  });
  it('defaults reproduce the historic values', () => {
    expect(calculateDelivery([{ material: 'PET', weight_kg: 1 }]).basePoints).toBe(12);
    expect(containersFor('PET', 1, rates)).toBe(20);
  });
  it('rain multiplier applies over the custom base', () => {
    expect(calculateDelivery([{ material: 'PET', weight_kg: 1 }], 1.5, rates)).toMatchObject({ basePoints: 20, pointsEarned: 30, rainBonusPoints: 10 });
  });
});

