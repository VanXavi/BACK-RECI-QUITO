import { stationSeeds } from '../../src/core/database/seed-data.js';
import { createTestDb } from '../helpers/test-db.js';
import { recyclingStations } from '../../src/core/database/schema/index.js';

describe('stationSeeds (los 18 puntos verdes)', () => {
  it('son 18, con códigos y nombres únicos', () => {
    expect(stationSeeds).toHaveLength(18);
    expect(new Set(stationSeeds.map((s) => s.code)).size).toBe(18);
    expect(new Set(stationSeeds.map((s) => s.name)).size).toBe(18);
  });

  it('cubren las 4 zonas (4 Norte, 6 Centro, 4 Sur, 4 Valles)', () => {
    const count = (z: string) => stationSeeds.filter((s) => s.zone === z).length;
    expect([count('NORTE'), count('CENTRO'), count('SUR'), count('VALLES')]).toEqual([4, 6, 4, 4]);
  });

  it('tienen coordenadas dentro de Quito y sus valles', () => {
    for (const s of stationSeeds) {
      const [lat, lng] = [Number(s.latitude), Number(s.longitude)];
      expect(lat, s.code).toBeGreaterThan(-0.4);
      expect(lat, s.code).toBeLessThan(-0.05);
      expect(lng, s.code).toBeGreaterThan(-78.6);
      expect(lng, s.code).toBeLessThan(-78.35);
    }
  });

  it('aceptan los tres materiales y se insertan en la BD real sin violar constraints', async () => {
    expect(stationSeeds.every((s) => ['PET', 'ALUMINUM', 'CARDBOARD'].every((m) => s.acceptedMaterials!.includes(m)))).toBe(true);
    const { db, close } = await createTestDb();
    try {
      await db.insert(recyclingStations).values(stationSeeds);
      expect(await db.select().from(recyclingStations)).toHaveLength(18);
    } finally {
      await close();
    }
  });
});
