export type Zone = 'NORTE' | 'CENTRO' | 'SUR' | 'VALLES';

/** Palabras clave de barrios/estaciones por zona (las mismas zonas de los 18 Puntos Verdes). */
const KEYWORDS: [Zone, RegExp][] = [
  ['VALLES', /valles?|cumbay|tumbaco|sangolqu|rumi[nñ]ahui|san rafael|chillos|pomasqui? valle/i],
  ['NORTE', /norte|labrador|bicentenario|carolina|calder[oó]n|carapungo|iñaquito|inaquito|cotocollao|quito norte/i],
  ['SUR', /\bsur\b|quitumbe|solanda|recreo|cardenal|chillogallo|guamani|guaman[ií]|turubamba/i],
  ['CENTRO', /centro|yavirac|san roque|loma|panecillo|san francisco|24 de mayo|alameda|ejido|am[eé]rica/i],
];

/** Zona de un sector de texto libre («Sector Yavirac · Quito» → CENTRO). Sin pistas → CENTRO. */
export function zoneForSector(sector: string | null | undefined): Zone {
  if (!sector) return 'CENTRO';
  for (const [zone, re] of KEYWORDS) if (re.test(sector)) return zone;
  return 'CENTRO';
}
