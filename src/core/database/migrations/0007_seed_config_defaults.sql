-- Valores iniciales de la configuración editable desde el panel (los que antes estaban fijos en el código).
INSERT INTO "material_rates" ("material", "points_per_kg", "unit_weight_kg") VALUES
  ('PET', 12.00, 0.0250),
  ('ALUMINUM', 30.00, 0.0140),
  ('CARDBOARD', 4.00, 0.1000)
ON CONFLICT ("material") DO NOTHING;
--> statement-breakpoint
INSERT INTO "app_settings" ("key", "value") VALUES
  ('rain_bonus_multiplier', '1.1'::jsonb),
  ('redemption_ttl_days', '30'::jsonb)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
-- Palabras clave sector → zona (antes regex en weather/utils/sector.ts). Prioridad: VALLES, NORTE, SUR, CENTRO.
INSERT INTO "sector_rules" ("zone", "keyword", "position") VALUES
  ('VALLES', 'valle', 10),
  ('VALLES', 'cumbay', 20),
  ('VALLES', 'tumbaco', 30),
  ('VALLES', 'sangolqu', 40),
  ('VALLES', 'ruminahui', 50),
  ('VALLES', 'san rafael', 60),
  ('VALLES', 'chillos', 70),
  ('NORTE', 'norte', 80),
  ('NORTE', 'labrador', 90),
  ('NORTE', 'bicentenario', 100),
  ('NORTE', 'carolina', 110),
  ('NORTE', 'calderon', 120),
  ('NORTE', 'carapungo', 130),
  ('NORTE', 'inaquito', 140),
  ('NORTE', 'cotocollao', 150),
  ('SUR', 'sur', 160),
  ('SUR', 'quitumbe', 170),
  ('SUR', 'solanda', 180),
  ('SUR', 'recreo', 190),
  ('SUR', 'cardenal', 200),
  ('SUR', 'chillogallo', 210),
  ('SUR', 'guamani', 220),
  ('SUR', 'turubamba', 230),
  ('CENTRO', 'centro', 240),
  ('CENTRO', 'yavirac', 250),
  ('CENTRO', 'san roque', 260),
  ('CENTRO', 'loma', 270),
  ('CENTRO', 'panecillo', 280),
  ('CENTRO', 'san francisco', 290),
  ('CENTRO', '24 de mayo', 300),
  ('CENTRO', 'alameda', 310),
  ('CENTRO', 'ejido', 320),
  ('CENTRO', 'america', 330);
