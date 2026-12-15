import { matchZone, normalizeText, zoneForSector, type SectorRule } from './sector-zone.js';

// Las mismas palabras clave que siembra la migración 0007 (orden de prioridad: VALLES, NORTE, SUR, CENTRO).
const SEED: [SectorRule['zone'], string[]][] = [
  ['VALLES', ['valle', 'cumbay', 'tumbaco', 'sangolqu', 'ruminahui', 'san rafael', 'chillos']],
  ['NORTE', ['norte', 'labrador', 'bicentenario', 'carolina', 'calderon', 'carapungo', 'inaquito', 'cotocollao']],
  ['SUR', ['sur', 'quitumbe', 'solanda', 'recreo', 'cardenal', 'chillogallo', 'guamani', 'turubamba']],
  ['CENTRO', ['centro', 'yavirac', 'san roque', 'loma', 'panecillo', 'san francisco', '24 de mayo', 'alameda', 'ejido', 'america']],
];
const rules: SectorRule[] = SEED.flatMap(([zone, ks]) => ks.map((keyword) => ({ zone, keyword, enabled: true })))
  .map((r, i) => ({ ...r, id: i + 1, position: (i + 1) * 10 }));

describe('normalizeText', () => {
  it('lowercases, strips accents and punctuation', () => {
    expect(normalizeText('  Cumbayá · Quito!  ')).toBe('cumbaya quito');
    expect(normalizeText('Iñaquito')).toBe('inaquito');
  });
});

describe('zoneForSector (reglas sembradas = comportamiento histórico)', () => {
  it.each([
    ['Sector Yavirac · Quito', 'CENTRO'],
    ['La Carolina', 'NORTE'],
    ['Calderón / Carapungo', 'NORTE'],
    ['Quitumbe', 'SUR'],
    ['Solanda · Quito', 'SUR'],
    ['Cumbayá', 'VALLES'],
    ['Valle de los Chillos', 'VALLES'],
    ['Sangolquí', 'VALLES'],
    ['Quito Norte', 'NORTE'],
    ['Rumiñahui', 'VALLES'],
    ['Iñaquito', 'NORTE'],
    ['Sector Sur', 'SUR'],
    ['América y 10 de Agosto', 'CENTRO'],
  ] as const)('%s → %s', (sector, zone) => expect(zoneForSector(sector, rules)).toBe(zone));

  it('defaults to CENTRO without clues, null or empty', () => {
    for (const s of [null, undefined, '', 'Algún lugar']) expect(zoneForSector(s, rules)).toBe('CENTRO');
  });

  it('matches at the start of a word, so "sur" does not fire inside another word', () => {
    expect(zoneForSector('Insurgentes', rules)).toBe('CENTRO');
    expect(zoneForSector('Sur de Quito', rules)).toBe('SUR');
  });
});

describe('matchZone', () => {
  const r = (id: number, zone: SectorRule['zone'], keyword: string, position: number, enabled = true): SectorRule => ({ id, zone, keyword, position, enabled });

  it('the lowest position wins and reports the rule', () => {
    const list = [r(1, 'SUR', 'centro sur', 20), r(2, 'NORTE', 'centro', 10)];
    expect(matchZone('Centro Sur', list)).toMatchObject({ zone: 'NORTE', rule: { id: 2 } });
  });

  it('disabled rules are ignored', () => {
    expect(matchZone('Cumbayá', [r(1, 'VALLES', 'cumbaya', 1, false)])).toEqual({ zone: 'CENTRO', rule: null });
  });

  it('keywords are normalized when matching, so accents in a rule still work', () => {
    expect(matchZone('Cumbaya', [r(1, 'VALLES', 'Cumbayá', 1)]).zone).toBe('VALLES');
  });

  it('an empty keyword never matches', () => {
    expect(matchZone('Anything', [r(1, 'SUR', '', 1)]).rule).toBeNull();
  });
});
