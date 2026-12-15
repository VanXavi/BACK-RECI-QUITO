import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ApiError } from './errors';

/**
 * El backend responde 422 con mensajes «campo: motivo». Los que coinciden con un campo del formulario se pintan bajo ese campo;
 * devuelve los que no, para mostrarlos como mensaje general.
 */
export function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T>, error: unknown): string[] {
  if (!(error instanceof ApiError) || error.status !== 422) return error instanceof Error ? [error.message] : ['Error inesperado'];
  const rest: string[] = [];
  const known = Object.keys(form.getValues());
  for (const message of error.messages) {
    const [field, ...text] = message.split(': ');
    const root = field?.split('.')[0];
    if (field && root && text.length && known.includes(root)) form.setError(root as Path<T>, { type: 'server', message: text.join(': ') });
    else rest.push(message);
  }
  return rest;
}
