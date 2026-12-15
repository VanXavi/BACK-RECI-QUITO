import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatInt } from '@/lib/format';
import type { Pagination } from '@/types/api';

export function PaginationBar({ pagination, onPage }: { pagination: Pagination; onPage: (page: number) => void }) {
  const { page, total_pages, total } = pagination;
  return (
    <div className="flex items-center justify-between pt-3 text-sm text-muted-foreground">
      <span>{formatInt(total)} {total === 1 ? 'resultado' : 'resultados'}</span>
      <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" aria-label="Página anterior" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="size-4" />
        </Button>
        <span>Página {page} de {total_pages}</span>
        <Button size="icon" variant="outline" aria-label="Página siguiente" disabled={page >= total_pages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
