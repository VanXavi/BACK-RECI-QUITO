import { zoneForSector } from './sector.js';

describe('zoneForSector', () => {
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
  ])('%s → %s', (sector, zone) => expect(zoneForSector(sector)).toBe(zone));

  it('defaults to CENTRO without clues, null or empty', () => {
    expect(zoneForSector(null)).toBe('CENTRO');
    expect(zoneForSector(undefined)).toBe('CENTRO');
    expect(zoneForSector('')).toBe('CENTRO');
    expect(zoneForSector('Algún lugar')).toBe('CENTRO');
  });
});
