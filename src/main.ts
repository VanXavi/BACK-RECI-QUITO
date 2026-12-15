import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<FastifyAdapter>(AppModule, new FastifyAdapter());
  app.enableCors();

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
