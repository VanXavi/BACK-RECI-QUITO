import { setupServer } from 'msw/node';

/** Servidor de la API simulada: cada prueba registra sus manejadores con `server.use(...)`. */
export const server = setupServer();
