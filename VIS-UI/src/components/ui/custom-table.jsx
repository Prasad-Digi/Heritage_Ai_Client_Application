import React, { useState, useEffect } from "react";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from "./pagination";

const CommonTable = ({
  columns,
  data,
  pageCount,
  onChange,
  filters,
  onClick,
  isLoading = false,
  newEntries = [], // 👈 new rows from Pusher
  onNewEntriesProcessed, // 👈 callback after processing new rows
}) => {
  const [page, setPage] = useState(1);
  const [displayData, setDisplayData] = useState(data || []);
  const [animatingRows, setAnimatingRows] = useState(new Set());

  // keep sync with API data
  useEffect(() => {
    setDisplayData(data || []);
  }, [data]);

  // handle pagination change
  useEffect(() => {
    if (Number.isInteger(parseInt(filters?.page))) {
      setPage(filters.page);
    }
  }, [filters]);

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pageCount) return;
    setPage(newPage);
    onChange?.(newPage);
  };

  // 👇 insert new entries (only if on page 1)
  useEffect(() => {
    if (newEntries.length === 0) return;
    if (page !== 1) {
      onNewEntriesProcessed?.(); // clear buffer
      return;
    }

    const newRowIds = newEntries.map(
      (entry, index) => entry.id || entry._id || `new-${Date.now()}-${index}`
    );

    setDisplayData((prev) =>
      [...newEntries, ...prev].slice(0, filters?.limit || 10)
    );
    setAnimatingRows(new Set(newRowIds));

    setTimeout(() => setAnimatingRows(new Set()), 1200);

    onNewEntriesProcessed?.();
  }, [newEntries, page]);

  const renderPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (pageCount <= maxVisible + 2) {
      for (let i = 1; i <= pageCount; i++) {
        pages.push(i);
      }
    } else {
      const start = Math.max(2, page - 1);
      const end = Math.min(pageCount - 1, page + 1);

      pages.push(1);

      if (start > 2) pages.push("ellipsis-start");
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < pageCount - 1) pages.push("ellipsis-end");

      pages.push(pageCount);
    }

    return pages.map((p, idx) => {
      if (p === "ellipsis-start" || p === "ellipsis-end") {
        return (
          <PaginationItem key={p + idx}>
            <PaginationEllipsis />
          </PaginationItem>
        );
      }
      return (
        <PaginationItem key={p}>
          <PaginationLink
            isActive={page === p}
            onClick={() => handlePageChange(p)}
          >
            {p}
          </PaginationLink>
        </PaginationItem>
      );
    });
  };

  const renderSkeleton = () =>
    Array.from(new Array(6)).map((_, rowIndex) => (
      <TableRow key={rowIndex}>
        {columns.map((col, colIndex) => (
          <TableCell key={colIndex}>
            <div className="h-5 w-3/4 animate-pulse rounded bg-gray-100 dark:bg-gray-100" />
          </TableCell>
        ))}
      </TableRow>
    ));

  const getRowId = (row, index) => row.id || row._id || `row-${index}`;
  const isNewRow = (row, index) => animatingRows.has(getRowId(row, index));

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead key={col.key}>{col.header}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            renderSkeleton()
          ) : displayData.length > 0 ? (
            displayData.map((row, rowIndex) => {
              const rowId = getRowId(row, rowIndex);
              const isAnimating = isNewRow(row, rowIndex);

              return (
                <TableRow
                  key={rowId}
                  className={`transition-all duration-700 ease-out ${
                    isAnimating
                      ? "bg-blue-50 animate-slideInFromTop"
                      : "hover:bg-gray-50"
                  }`}
                >
                  {columns.map((col) => (
                    <TableCell key={col.key}>
                      {col.render ? col.render(row, onClick) : row[col.key]}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-6">
                No records found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {pageCount > 1 && !isLoading && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => handlePageChange(page - 1)}
                className={page === 1 ? "pointer-events-none opacity-50" : ""}
              />
            </PaginationItem>
            {renderPageNumbers()}
            <PaginationItem>
              <PaginationNext
                onClick={() => handlePageChange(page + 1)}
                className={
                  page === pageCount ? "pointer-events-none opacity-50" : ""
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      {/* Row Animation */}
      <style jsx>{`
        @keyframes slideInFromTop {
          0% {
            transform: translateY(-100%);
            opacity: 0;
          }
          100% {
            transform: translateY(0);
            opacity: 1;
          }
        }
        .animate-slideInFromTop {
          animation: slideInFromTop 0.5s ease forwards;
        }
      `}</style>
    </div>
  );
};

export default CommonTable;
