export type Material = 'PET' | 'ALUMINUM' | 'CARDBOARD';
export const MATERIALS: readonly Material[] = ['PET', 'ALUMINUM', 'CARDBOARD'];

/** Peso de un envase en kg (PRD 6.3): botella PET 25 g, lata 14 g, cartón compacto 100 g (supuesto documentado). */
export const UNIT_WEIGHT_KG: Record<Material, number> = {
  PET: 0.025,
  ALUMINUM: 0.014,
  CARDBOARD: 0.1,
};

/** PUNTOS por kg reciclado. Valores iniciales de producto: el PRD no los fija. */
export const POINTS_PER_KG: Record<Material, number> = {
  PET: 12,
  ALUMINUM: 30,
  CARDBOARD: 4,
};

/** Multiplicador cuando hay bono por lluvia (PRD 6.6). */
export const RAIN_BONUS_MULTIPLIER = 1.1;

/** Envases desviados = peso / peso unitario (redondeo hacia abajo, tolerante a error de coma flotante). */
export function containersFor(material: Material, weightKg: number): number {
  return Math.floor(weightKg / UNIT_WEIGHT_KG[material] + 1e-9);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type DeliveryInputItem = { material: Material; weight_kg: number };
export type DeliveryItemResult = { material: Material; units: number; weightKg: number };
export type DeliveryCalculation = {
  items: DeliveryItemResult[];
  totalWeightKg: number;
  containersDiverted: number;
  basePoints: number;
  rainBonusPoints: number;
  pointsEarned: number;
  rainBonusApplied: boolean;
};

/** Cálculo puro de una entrega: envases, puntos base y bono por lluvia. */
export function calculateDelivery(items: DeliveryInputItem[], rainMultiplier = 1): DeliveryCalculation {
  const results = items.map((i) => ({
    material: i.material,
    units: containersFor(i.material, i.weight_kg),
    weightKg: round2(i.weight_kg),
  }));
  const basePoints = Math.round(items.reduce((sum, i) => sum + i.weight_kg * POINTS_PER_KG[i.material], 0));
  const total = Math.round(basePoints * rainMultiplier);
  return {
    items: results,
    totalWeightKg: round2(results.reduce((s, i) => s + i.weightKg, 0)),
    containersDiverted: results.reduce((s, i) => s + i.units, 0),
    basePoints,
    rainBonusPoints: total - basePoints,
    pointsEarned: total,
    rainBonusApplied: rainMultiplier > 1 && total > basePoints,
  };
}

/** Distancia Haversine en km (misma fórmula que usa la consulta SQL del listado). */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
