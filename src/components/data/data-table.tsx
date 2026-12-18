import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ProposedRecord } from "@/types/proposed";

export type DataColumn = { key: string; label: string; format?: "amount" | "date" | "status" };

function renderValue(value: unknown, format?: DataColumn["format"]) {
  if (value === null || value === undefined || value === "") return "—";
  if (format === "amount" && typeof value === "number") {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 2,
    }).format(value);
  }
  if (format === "date" && typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString("id-ID");
  }
  return String(value);
}

export function DataTable({ rows, columns }: { rows: ProposedRecord[]; columns: DataColumn[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column.key}>{column.label}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, rowIndex) => (
          <TableRow key={String(row["id"] ?? rowIndex)}>
            {columns.map((column) => {
              const value = row[column.key];
              return (
                <TableCell
                  key={column.key}
                  className={column.key === "id" ? "max-w-56 truncate font-mono text-xs" : ""}
                >
                  {column.format === "status" && value != null ? (
                    <Badge variant="outline" className="font-mono text-[0.6875rem]">
                      {String(value)}
                    </Badge>
                  ) : (
                    renderValue(value, column.format)
                  )}
                </TableCell>
              );
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
