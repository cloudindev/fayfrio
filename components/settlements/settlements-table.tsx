"use client";

import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { AlertTriangle, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Money } from "@/components/app/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface SettlementRow {
  driverId: string;
  driverName: string;
  active: boolean;
  workedDays: number;
  subtotalCents: number;
  adjustmentsCount: number;
  totalCents: number;
  pendingWarnings: string[];
}

function sortable(label: string) {
  function SortableHeader({
    column,
  }: {
    column: { toggleSorting: (desc?: boolean) => void; getIsSorted: () => false | "asc" | "desc" };
  }) {
    const sorted = column.getIsSorted();
    return (
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2"
        onClick={() => column.toggleSorting(sorted === "asc")}
      >
        {label} <ArrowUpDown className="size-3.5" aria-hidden />
      </Button>
    );
  }
  return SortableHeader;
}

export function SettlementsTable({ rows, month }: { rows: SettlementRow[]; month: string }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columns: ColumnDef<SettlementRow>[] = [
    {
      accessorKey: "driverName",
      header: sortable("Chofer"),
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Link
            href={`/choferes/${row.original.driverId}/${month}`}
            className="font-medium hover:underline"
          >
            {row.original.driverName}
          </Link>
          {!row.original.active && <Badge variant="secondary">Inactivo</Badge>}
          {row.original.pendingWarnings.length > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="Avisos" className="text-amber-600">
                  <AlertTriangle className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-72">
                {row.original.pendingWarnings.join(" · ")}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      accessorKey: "workedDays",
      header: sortable("Días"),
      cell: ({ getValue }) => <span className="tabular-nums">{getValue<number>()}</span>,
    },
    {
      accessorKey: "subtotalCents",
      header: sortable("Subtotal"),
      cell: ({ getValue }) => <Money cents={getValue<number>()} />,
    },
    {
      accessorKey: "adjustmentsCount",
      header: "Ajustes",
      cell: ({ getValue }) => <span className="tabular-nums">{getValue<number>() || "—"}</span>,
    },
    {
      accessorKey: "totalCents",
      header: sortable("Total"),
      cell: ({ getValue }) => <Money cents={getValue<number>()} className="font-semibold" />,
    },
  ];
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (rows.length === 0)
    return (
      <p className="rounded-xl border bg-background p-6 text-center text-sm text-muted-foreground">
        No hay choferes con datos en este mes.
      </p>
    );

  return (
    <div className="rounded-xl border bg-background">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((h) => (
                <TableHead
                  key={h.id}
                  className={h.column.id === "driverName" ? "" : "text-right [&>button]:ml-auto"}
                >
                  {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={cell.column.id === "driverName" ? "" : "text-right"}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
