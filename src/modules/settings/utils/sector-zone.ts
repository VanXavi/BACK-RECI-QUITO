export type Zone = 'NORTE' | 'CENTRO' | 'SUR' | 'VALLES';

export type SectorRule = { id: number; zone: Zone; keyword: string; position: number; enabled: boolean };

/** Minúsculas, sin acentos ni signos raros, espacios colapsados: «Cumbayá · Quito» → «cumbaya quito». */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** ¿Aparece `keyword` (ya normalizada) empezando al inicio de una palabra del texto normalizado? */
function matches(normalizedSector: string, keyword: string): boolean {
  if (!keyword) return false;
  const hay = ` ${normalizedSector}`;
  return hay.includes(` ${keyword}`);
}

export type ZoneMatch = { zone: Zone; rule: SectorRule | null };

/**
 * Zona de un sector de texto libre («Sector Yavirac · Quito» → CENTRO): la primera regla habilitada (por `position`)
 * cuya palabra clave aparece al inicio de una palabra del sector. Sin coincidencia → CENTRO.
 */
export function matchZone(sector: string | null | undefined, rules: readonly SectorRule[]): ZoneMatch {
  if (!sector) return { zone: 'CENTRO', rule: null };
  const normalized = normalizeText(sector);
  const ordered = [...rules].filter((r) => r.enabled).sort((a, b) => a.position - b.position || a.id - b.id);
  for (const rule of ordered) if (matches(normalized, normalizeText(rule.keyword))) return { zone: rule.zone, rule };
  return { zone: 'CENTRO', rule: null };
}

export function zoneForSector(sector: string | null | undefined, rules: readonly SectorRule[]): Zone {
  return matchZone(sector, rules).zone;
}
