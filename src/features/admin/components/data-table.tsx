"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Columns declare `meta: { align: "right" }` for numeric data. Only the cells
 * ever honoured it, so a right-aligned figure sat under a left-aligned
 * heading — «Эхлэх үнэ» over a price flush to the far edge of the column read
 * as two different columns. The header and the cell now share one source.
 */
type ColumnAlign = "left" | "right";
function alignOf(meta: unknown): ColumnAlign {
  return (meta as { align?: ColumnAlign } | undefined)?.align === "right"
    ? "right"
    : "left";
}

/**
 * Shared admin table on @tanstack/react-table: client-side sorting on any
 * column with `enableSorting`, optional global text filter and pagination.
 * Server components fetch the rows; the column defs live in a per-page
 * client component because they contain render functions.
 */

/**
 * Tailwind's `md`. Used to render *either* the cards or the table — hiding one
 * with CSS mounted both, so `/admin/inventory` built two RestockControls per
 * row (two controlled inputs and a Dialog each) on the phone it was built for.
 */
function useIsPhone() {
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return isPhone;
}

/**
 * Anything the operator could have meant to click INSIDE a clickable row — a
 * link, a row-action menu, a stock input. Without this, `rowHref` would eat
 * every one of them: the click bubbles to the row and navigates away instead
 * of opening the menu the operator aimed at.
 */
function isInteractive(target: EventTarget | null): boolean {
  return Boolean(
    (target as HTMLElement | null)?.closest(
      "a,button,input,select,textarea,label,[role='button'],[role='menuitem'],[role='checkbox'],[data-no-row-link]",
    ),
  );
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  /** Placeholder → renders a search box doing a global contains-filter. */
  searchPlaceholder?: string;
  /** Rows per page; 0 disables pagination (default 20). */
  pageSize?: number;
  emptyText?: string;
  /** Accessible name for the table and its search box (WCAG 1.3.1 / 3.3.2). */
  label: string;
  /**
   * Optional phone layout. A table with 6+ columns can only scroll sideways on
   * a phone, which puts the last column's controls off-screen — so when this is
   * given, a phone renders cards instead of the table (one tree, not both).
   * Search and pagination are shared; the phone gets its own sort control,
   * since the sort buttons live in the table header it never renders.
   */
  renderCard?: (row: TData) => React.ReactNode;
  /**
   * Makes the whole table row clickable, navigating to the returned href.
   *
   * The row's own primary cell keeps its real `<a>`: that is what a keyboard
   * and a screen reader follow, and what a middle-click opens in a tab — the
   * row click is a pointer convenience on top of it, not a replacement. So no
   * `tabIndex` here, which would add a second, unlabelled tab stop per row.
   */
  rowHref?: (row: TData) => string;
  /**
   * Turn off the phone-only sort control. Set it when the page already owns
   * sorting — the products list sorts through the URL in its own toolbar, so
   * a phone was getting two «Эрэмбэ» dropdowns that sorted by different
   * mechanisms and disagreed with each other.
   */
  phoneSort?: boolean;
  /**
   * Эрэмбийг сервер хийдэг үед (жишээ нь URL-ээр). Багана дарах эсвэл утасны
   * «Эрэмбэ» сонголт `onSortingChange`-ийг дуудна; мөрүүдийг энд дахин
   * эрэмбэлэхгүй — тэгвэл зөвхөн ачаалагдсан нэг хуудсыг эрэмбэлээд, нийт
   * жагсаалттай зөрчилдөнө. `resetLabel` нь эрэмбэгүй (анхдагч) сонголтын нэр.
   */
  manualSort?: {
    sorting: SortingState;
    onSortingChange: (next: SortingState) => void;
    resetLabel?: string;
  };
  /** Нягт хүснэгт: нүдний хажуугийн зай 16px биш 12px (олон баганатай жагсаалт). */
  dense?: boolean;
}

export function DataTable<TData>({
  columns,
  data,
  searchPlaceholder,
  pageSize = 20,
  emptyText = "Мэдээлэл алга",
  label,
  renderCard,
  rowHref,
  phoneSort = true,
  manualSort,
  dense = false,
}: DataTableProps<TData>) {
  const router = useRouter();
  const [localSorting, setLocalSorting] = useState<SortingState>([]);
  const sorting = manualSort ? manualSort.sorting : localSorting;
  const setSorting = (
    updater: SortingState | ((old: SortingState) => SortingState),
  ) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    if (manualSort) manualSort.onSortingChange(next);
    else setLocalSorting(next);
  };
  const cellPad = dense ? "px-3" : undefined;
  const [globalFilter, setGlobalFilter] = useState("");
  const searchId = useId();
  const sortId = useId();
  const isPhone = useIsPhone();
  // Server-render the table: it is the complete markup, so a phone that never
  // reaches the effect still gets every row and every cell.
  const showCards = Boolean(renderCard) && isPhone;

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    manualSorting: Boolean(manualSort),
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(pageSize > 0
      ? {
          getPaginationRowModel: getPaginationRowModel(),
          initialState: { pagination: { pageSize } },
        }
      : {}),
    globalFilterFn: "includesString",
  });

  const pageCount = table.getPageCount();
  const sortableColumns = table
    .getAllColumns()
    .filter((c) => c.getCanSort())
    .map((c) => ({
      id: c.id,
      label: typeof c.columnDef.header === "string" ? c.columnDef.header : c.id,
    }));
  const filteredCount = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize: currentPageSize } = table.getState().pagination;
  const firstRow = pageIndex * currentPageSize;
  const showSort = showCards && phoneSort && sortableColumns.length > 0;
  const lastRow = Math.min(firstRow + currentPageSize, filteredCount);

  return (
    <div className="space-y-3">
      {/* Утсан дээр хайлт + эрэмбэ нэг мөрөнд (хайлт үлдсэн өргөнийг
          дүүргэнэ); өмнө нь хоёр тусдаа мөр, хайлт 256px-д тогтсон байв. */}
      {(searchPlaceholder !== undefined || showSort) && (
        <div className="flex items-center gap-2">
          {searchPlaceholder !== undefined && (
            <div className="relative min-w-0 flex-1 md:max-w-64">
              <label htmlFor={searchId} className="sr-only">
                {searchPlaceholder}
              </label>
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                id={searchId}
                type="search"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder={searchPlaceholder}
                // text-base on mobile, or iOS Safari zooms the page on focus.
                className="bg-secondary field-edge h-11 w-full rounded-md pr-3 pl-9 text-base md:h-9 md:text-sm"
              />
            </div>
          )}
          {showSort && (
            <>
              <span id={sortId} className="sr-only">
                Эрэмбэ
              </span>
              {/* The sort buttons live in the table header, which the phone
                  never renders — without this there is no way to sort at all.
                  A native <select> here drew the browser's own grey list on top
                  of a themed page; this is the same control as every other
                  dropdown in the panel. */}
              <Select
                value={
                  sorting[0]
                    ? `${sorting[0].id}:${sorting[0].desc ? "desc" : "asc"}`
                    : "none"
                }
                onValueChange={(v) => {
                  if (v === "none") return setSorting([]);
                  const [id, dir] = v.split(":");
                  setSorting([{ id, desc: dir === "desc" }]);
                }}
              >
                <SelectTrigger
                  aria-labelledby={sortId}
                  className={cn(
                    "h-11 shrink-0 gap-1.5",
                    searchPlaceholder !== undefined
                      ? "w-auto max-w-[45%]"
                      : "flex-1",
                  )}
                >
                  <ArrowUpDown
                    className="size-4 shrink-0 opacity-60"
                    aria-hidden
                  />
                  <span className="truncate">
                    {sorting[0] ? <SelectValue /> : "Эрэмбэ"}
                  </span>
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="none">
                    {manualSort?.resetLabel ?? "Эрэмбэлэхгүй"}
                  </SelectItem>
                  {sortableColumns.map((c) => [
                    <SelectItem key={`${c.id}:asc`} value={`${c.id}:asc`}>
                      {c.label} — өсөхөөр
                    </SelectItem>,
                    <SelectItem key={`${c.id}:desc`} value={`${c.id}:desc`}>
                      {c.label} — буурахаар
                    </SelectItem>,
                  ])}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      )}

      {showCards && renderCard ? (
        <>
          {table.getRowModel().rows.length === 0 ? (
            <p className="bg-card text-muted-foreground rounded-lg py-10 text-center text-sm">
              {emptyText}
            </p>
          ) : (
            <ul role="list" aria-label={label} className="space-y-2">
              {table.getRowModel().rows.map((row) => (
                <li key={row.id}>
                  <Card className="p-4">{renderCard(row.original)}</Card>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Card className="overflow-hidden">
          <Table aria-label={label}>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const dir = header.column.getIsSorted();
                    const align = alignOf(header.column.columnDef.meta);
                    return (
                      <TableHead
                        key={header.id}
                        className={cn(
                          cellPad,
                          align === "right" && "text-right",
                        )}
                        aria-sort={
                          !canSort
                            ? undefined
                            : dir === "asc"
                              ? "ascending"
                              : dir === "desc"
                                ? "descending"
                                : "none"
                        }
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              "hover:text-foreground inline-flex items-center gap-1",
                              dir && "text-foreground",
                              // An inline-flex button inside a right-aligned
                              // cell still needs the cell's own alignment to
                              // push it over.
                              align === "right" && "justify-end",
                            )}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {dir === "asc" ? (
                              <ArrowUp className="size-3" />
                            ) : dir === "desc" ? (
                              <ArrowDown className="size-3" />
                            ) : (
                              <ArrowUpDown className="size-3 opacity-50" />
                            )}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="text-muted-foreground py-10 text-center"
                  >
                    {emptyText}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => {
                  const href = rowHref?.(row.original);
                  return (
                    // `TableRow`'s `border-t` is dead — globals.css collapses every
                    // border to transparent — so rows are separated the way
                    // DESIGN.md prescribes: with the next colour layer.
                    <TableRow
                      key={row.id}
                      className={cn(
                        "even:bg-muted/40 hover:bg-muted/70",
                        href && "cursor-pointer",
                      )}
                      onClick={
                        href
                          ? (e) => {
                              if (isInteractive(e.target)) return;
                              // Selecting a phone number to copy it ends in a
                              // click too; that must not navigate away.
                              if (window.getSelection()?.toString()) return;
                              // Cmd/Ctrl-click opens a tab, as it would on the
                              // link inside the row.
                              if (e.metaKey || e.ctrlKey)
                                window.open(href, "_blank");
                              else router.push(href);
                            }
                          : undefined
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            cellPad,
                            alignOf(cell.column.columnDef.meta) === "right" &&
                              "text-right",
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {pageSize > 0 && filteredCount > 0 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          {/* The row total matters: without it a filter that matches 3 rows and
              one that matches 300 look identical from the page counter. Same
              wording as ServerPager — «Нийт N», with the visible range only
              once there is more than one page to be on. */}
          <span className="text-muted-foreground">
            Нийт {filteredCount.toLocaleString("mn-MN")}
            {pageCount > 1 && (
              <>
                {" · "}
                {(firstRow + 1).toLocaleString("mn-MN")}–
                {lastRow.toLocaleString("mn-MN")}
              </>
            )}
          </span>
          {pageCount > 1 && (
            <>
              <Button
                variant="secondary"
                size="sm"
                className="h-11 md:h-9"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                Өмнөх
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="h-11 md:h-9"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                Дараах
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
