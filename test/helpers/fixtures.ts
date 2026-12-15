import { recyclingStations } from '../../src/core/database/schema/index.js';
import type { TestDb } from './test-db.js';

const ALL = ['PET', 'ALUMINUM', 'CARDBOARD'];
type StationSeed = typeof recyclingStations.$inferInsert;

export const stationFixtures: StationSeed[] = [
  { code: 'ST-001', name: 'Estación El Labrador', zone: 'NORTE', address: 'a', latitude: '-0.1589200', longitude: '-78.4856100', acceptedMaterials: ALL },
  { code: 'ST-003', name: 'Parque La Carolina', zone: 'NORTE', address: 'b', latitude: '-0.1824600', longitude: '-78.4845200', acceptedMaterials: ALL },
  { code: 'ST-008', name: 'Plaza de San Francisco', zone: 'CENTRO', address: 'c', latitude: '-0.2204800', longitude: '-78.5152300', acceptedMaterials: ALL },
  { code: 'ST-012', name: 'Terminal Quitumbe', zone: 'SUR', address: 'd', latitude: '-0.2918400', longitude: '-78.5539200', acceptedMaterials: ALL },
  { code: 'ST-099', name: 'En mantenimiento', zone: 'SUR', address: 'e', latitude: '-0.2700000', longitude: '-78.5300000', status: 'MAINTENANCE', acceptedMaterials: ALL },
  { code: 'ST-098', name: 'Llena', zone: 'VALLES', address: 'f', latitude: '-0.2000000', longitude: '-78.4300000', status: 'FULL', acceptedMaterials: ALL },
  { code: 'ST-097', name: 'Solo PET', zone: 'VALLES', address: 'g', latitude: '-0.2100000', longitude: '-78.4000000', acceptedMaterials: ['PET'] },
];

/** Inserts the fixture stations and returns them keyed by code. */
export async function seedStations(db: TestDb) {
  const rows = await db.insert(recyclingStations).values(stationFixtures).returning();
  return Object.fromEntries(rows.map((r) => [r.code, r])) as Record<string, (typeof rows)[number]>;
}
