import { useEffect, useState } from "react";

const FIRST_PAGE_SIZE = 30;
const NEXT_PAGE_SIZE = 50;

export function useProgressivePagination<T>(items: T[], resetKey: string) {
  const [page, setPage] = useState(1);

  useEffect(() => setPage(1), [items.length, resetKey]);

  const totalPages = Math.max(
    1,
    1 + Math.ceil(Math.max(0, items.length - FIRST_PAGE_SIZE) / NEXT_PAGE_SIZE),
  );
  const pageSize = page === 1 ? FIRST_PAGE_SIZE : NEXT_PAGE_SIZE;
  const startIndex = page === 1 ? 0 : FIRST_PAGE_SIZE + (page - 2) * NEXT_PAGE_SIZE;
  const visibleItems = items.slice(startIndex, startIndex + pageSize);
  const rangeStart = items.length === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(items.length, startIndex + pageSize);

  return {
    page,
    setPage,
    totalPages,
    visibleItems,
    rangeStart,
    rangeEnd,
    pageSize,
  };
}

export function PaginationControls({
  page,
  totalPages,
  total,
  rangeStart,
  rangeEnd,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  rangeStart: number;
  rangeEnd: number;
  onPageChange: (page: number) => void;
}) {
  if (total <= 30) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
      <span>
        Mostrando <strong>{rangeStart}-{rangeEnd}</strong> de <strong>{total}</strong>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="min-w-20 text-center">Pagina {page} de {totalPages}</span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}
