import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const lastPage = Math.max(1, totalPages);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border py-3">
      <p className="text-sm text-muted-foreground">
        Halaman {page} dari {lastPage}
      </p>
      <div className="flex gap-2">
        <Button
          aria-label="Halaman sebelumnya"
          title="Sebelumnya"
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          aria-label="Halaman berikutnya"
          title="Berikutnya"
          variant="outline"
          size="icon"
          disabled={page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
