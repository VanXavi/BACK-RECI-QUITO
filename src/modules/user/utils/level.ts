export type Level = { name: string; min: number; nextAt: number | null };

/** Niveles por kg reciclados acumulados. Único lugar donde viven los umbrales. */
const LEVELS: readonly { name: string; min: number }[] = [
  { name: 'Semilla', min: 0 },
  { name: 'Brote', min: 10 },
  { name: 'Árbol', min: 50 },
  { name: 'Bosque', min: 150 },
];

export function computeLevel(totalKgRecovered: number): Level {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (totalKgRecovered >= LEVELS[i]!.min) idx = i;
  }
  return {
    name: LEVELS[idx]!.name,
    min: LEVELS[idx]!.min,
    nextAt: LEVELS[idx + 1]?.min ?? null,
  };
}
