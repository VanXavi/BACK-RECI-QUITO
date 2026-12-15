import type {
  ArgumentsHost,
  ExceptionFilter as NestExceptionFilter,
} from '@nestjs/common';
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';

type ErrorBody = {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  request_id?: string;
  timestamp: string;
};

function statusLabel(status: number): string {
  const labels: Record<number, string> = {
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    409: 'Conflict',
    422: 'Unprocessable Entity',
    429: 'Too Many Requests',
    500: 'Internal Server Error',
  };
  return labels[status] ?? HttpStatus[status] ?? 'Error';
}

@Catch()
export class HttpExceptionFilter implements NestExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (res && typeof res === 'object') {
        const body = res as Record<string, unknown>;
        if (Array.isArray(body.message)) {
          message = body.message as string[];
        } else if (typeof body.message === 'string') {
          message = body.message;
        } else if (typeof body.error === 'string') {
          message = body.error;
        }
      }
    }

    if (status >= 500) {
      // Detalle solo en el log (nunca en la respuesta): pila completa y request id para correlacionar.
      const detail = exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`Unhandled error on ${request.method} ${request.url.split('?')[0]} id=${request.id}`, detail);
    }

    const payload: ErrorBody = {
      success: false,
      statusCode: status,
      error: statusLabel(status),
      message,
      path: request.url.split('?')[0]!,
      request_id: request.id,
      timestamp: new Date().toISOString(),
    };

    reply.status(status).send(payload);
  }
}
