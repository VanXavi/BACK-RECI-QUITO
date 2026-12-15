import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PasswordHasher } from '@nestjs/authentication';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';
import { recyclingStations, rewards, users } from './schema/index.js';

function loadEnvFile(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

const hasher = new PasswordHasher();

const stationSeeds: (typeof recyclingStations.$inferInsert)[] = [
  { code: 'ST-001', name: 'Estación El Labrador', zone: 'NORTE', address: 'Intermodal Metro / Parque Bicentenario Sur', latitude: '-0.1589200', longitude: '-78.4856100', status: 'ONLINE', fillPercentage: 25, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-22:00' },
  { code: 'ST-002', name: 'Parque Bicentenario', zone: 'NORTE', address: 'Acceso Av. Amazonas y antiguo terminal aéreo', latitude: '-0.1458500', longitude: '-78.4879400', status: 'ONLINE', fillPercentage: 30, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-20:00' },
  { code: 'ST-003', name: 'Parque La Carolina', zone: 'NORTE', address: 'Bulevar Naciones Unidas y Av. Shyris', latitude: '-0.1824600', longitude: '-78.4845200', status: 'ONLINE', fillPercentage: 40, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-20:00' },
  { code: 'ST-004', name: 'Parque Central de Calderón', zone: 'NORTE', address: 'Plaza central Calderón / Carapungo', latitude: '-0.0978400', longitude: '-78.4231500', status: 'ONLINE', fillPercentage: 20, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-19:00' },
  { code: 'ST-005', name: 'Universidad Central del Ecuador', zone: 'CENTRO', address: 'Entrada Av. América y Plaza Indoamérica', latitude: '-0.1995200', longitude: '-78.5038400', status: 'ONLINE', fillPercentage: 35, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:30-21:00' },
  { code: 'ST-006', name: 'Sector La Loma Grande', zone: 'CENTRO', address: 'Calle Rocafuerte / Mirador Mama Cuchara', latitude: '-0.2238100', longitude: '-78.5074200', status: 'ONLINE', fillPercentage: 15, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-19:00' },
  { code: 'ST-007', name: 'Bulevar 24 de Mayo', zone: 'CENTRO', address: 'Paseo peatonal y quebrada de Jerusalén', latitude: '-0.2249500', longitude: '-78.5156800', status: 'ONLINE', fillPercentage: 45, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-20:00' },
  { code: 'ST-008', name: 'Plaza de San Francisco', zone: 'CENTRO', address: 'Centro Histórico / Acceso estación Metro', latitude: '-0.2204800', longitude: '-78.5152300', status: 'ONLINE', fillPercentage: 50, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-20:00' },
  { code: 'ST-009', name: 'Punto Verde Yavirac', zone: 'CENTRO', address: 'Sector Yavirac / Ladera El Panecillo', latitude: '-0.2314500', longitude: '-78.5189200', status: 'ONLINE', fillPercentage: 10, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-18:00' },
  { code: 'ST-010', name: 'Punto Verde San Roque', zone: 'CENTRO', address: 'Av. Mariscal Sucre y mercado San Roque', latitude: '-0.2241200', longitude: '-78.5216400', status: 'ONLINE', fillPercentage: 55, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-19:00' },
  { code: 'ST-011', name: 'Estación El Recreo', zone: 'SUR', address: 'Intercambiador Metro / Trolebús Sur', latitude: '-0.2536800', longitude: '-78.5218900', status: 'ONLINE', fillPercentage: 30, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-22:00' },
  { code: 'ST-012', name: 'Terminal Quitumbe', zone: 'SUR', address: 'Estación Multimodal Sur / Plataforma', latitude: '-0.2918400', longitude: '-78.5539200', status: 'ONLINE', fillPercentage: 35, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '05:00-23:00' },
  { code: 'ST-013', name: 'Parque Lineal Solanda', zone: 'SUR', address: 'Av. Ajaví y Calle J (prevención desbordes)', latitude: '-0.2664500', longitude: '-78.5387100', status: 'ONLINE', fillPercentage: 20, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-20:00' },
  { code: 'ST-014', name: 'Estación Cardenal de la Torre', zone: 'SUR', address: 'Av. Cardenal de la Torre y Solanda', latitude: '-0.2731200', longitude: '-78.5304800', status: 'ONLINE', fillPercentage: 25, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-21:00' },
  { code: 'ST-015', name: 'Parque Central de Cumbayá', zone: 'VALLES', address: 'Plaza central Cumbayá / Zona comercial', latitude: '-0.2036400', longitude: '-78.4342100', status: 'ONLINE', fillPercentage: 15, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-20:00' },
  { code: 'ST-016', name: 'Parque Central de Tumbaco', zone: 'VALLES', address: 'Av. Interoceánica y parque central Tumbaco', latitude: '-0.2108900', longitude: '-78.4017500', status: 'ONLINE', fillPercentage: 20, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-20:00' },
  { code: 'ST-017', name: 'San Rafael Triángulo de Piedra', zone: 'VALLES', address: 'Redondel El Triángulo / Valle de los Chillos', latitude: '-0.3059400', longitude: '-78.4526800', status: 'ONLINE', fillPercentage: 10, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-19:00' },
  { code: 'ST-018', name: 'Parque Central de Sangolquí', zone: 'VALLES', address: 'Parque Turismo / Centro cantón Rumiñahui', latitude: '-0.3341800', longitude: '-78.4475200', status: 'ONLINE', fillPercentage: 25, acceptedMaterials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '07:00-20:00' },
];

const rewardSeeds: (typeof rewards.$inferInsert)[] = [
  { brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito', subtitle: 'Pase QR válido en las 15 estaciones (Quitumbe a El Labrador).', category: 'transporte', pointsCost: 80, originalPrice: '0.45', redemptionType: 'QR_TICKET', imageUrl: null, logoUrl: null, terms: 'Válido en las 15 estaciones del Metro de Quito. Sujeto a disponibilidad operativa.', locations: ['Quitumbe','Morán Valverde','Solanda','El Calzado','El Recreo','La Magdalena','San Francisco','La Alameda','El Ejido','Universidad Central','La Pradera','La Carolina','Iñaquito','Jipijapa','El Labrador'], isActive: true },
  { brand: 'Kobe Sushi & Rolls', title: 'Descuento en Combo 50 Bocados Sushi', subtitle: '50% OFF: antes $24.00, paga $12.00. Válido en KOBE Quito.', category: 'comida', pointsCost: 150, originalPrice: '24.00', promoPrice: '12.00', redemptionType: 'COUPON_CODE', imageUrl: null, logoUrl: null, terms: '50% de descuento. Aplica en KOBE Quito. No acumulable con otras promociones.', locations: ['KOBE Quito'], isActive: true },
  { brand: 'KFC Ecuador', title: 'Combo KFC (2 Presas + Papas + Sundae + Pepsi)', subtitle: 'Cupón canjeable en locales KFC Quito participantes.', category: 'comida', pointsCost: 300, originalPrice: '7.99', redemptionType: 'COUPON_CODE', imageUrl: null, logoUrl: null, terms: 'Canjeable en locales KFC Quito participantes. Sujeto a stock.', locations: ['Locales KFC Quito participantes'], isActive: true },
  { brand: 'Multicines', title: 'Entrada 2D + Canguil Mediano', subtitle: 'Válido lunes a jueves en Multicines Quito (CCI, Recreo, Condado, Scala).', category: 'cine', pointsCost: 220, originalPrice: '9.50', redemptionType: 'COUPON_CODE', imageUrl: null, logoUrl: null, terms: 'Válido lunes a jueves en Multicines Quito (CCI, Recreo, Condado, Scala).', locations: ['Multicines CCI','Multicines Recreo','Multicines Condado','Multicines Scala'], isActive: true },
];

async function main(): Promise<void> {
  loadEnvFile();
  const connectionString =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/reciquito';
  const pool = new Pool({ connectionString });
  const db = drizzle({ client: pool, schema });

  await db
    .insert(recyclingStations)
    .values(stationSeeds)
    .onConflictDoNothing({ target: recyclingStations.code });

  const existingRewards = await db.select({ id: rewards.id }).from(rewards).limit(1);
  if (existingRewards.length === 0) {
    await db.insert(rewards).values(rewardSeeds);
  }

  await db
    .insert(users)
    .values({
      name: 'Iván',
      email: 'ivan@reciquito.ec',
      password: await hasher.hash('ReciQuito123!'),
      sector: 'Sector Yavirac · Quito',
      pointsBalance: 240,
      totalKgRecovered: '0.00',
      totalContainersDiverted: 0,
      avatarUrl: null,
    })
    .onConflictDoNothing({ target: users.email });

  console.log('Seed completed.');
  await pool.end();
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
