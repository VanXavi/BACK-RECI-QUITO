import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PasswordHasher } from '@nestjs/authentication';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';
import { recyclingStations, rewards, users } from './schema/index.js';
import { stationSeeds } from './seed-data.js';

function loadEnvFile(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

const hasher = new PasswordHasher();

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

  // El usuario demo tiene contraseña conocida: solo fuera de producción, salvo SEED_DEMO_USER=true.
  const demoUser = process.env.SEED_DEMO_USER ? process.env.SEED_DEMO_USER === 'true' : process.env.NODE_ENV !== 'production';
  if (demoUser) await db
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
