import { format, formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

export const formatDate = (iso: string | null | undefined) => (iso ? format(new Date(iso), 'dd MMM yyyy, HH:mm', { locale: es }) : '—');
export const formatAgo = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true, locale: es });
export const formatInt = (n: number) => new Intl.NumberFormat('es-EC').format(n);
export const formatDecimal = (n: number, digits = 2) => new Intl.NumberFormat('es-EC', { maximumFractionDigits: digits }).format(n);
export const formatMoney = (n: number | null) => (n === null ? '—' : new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(n));
