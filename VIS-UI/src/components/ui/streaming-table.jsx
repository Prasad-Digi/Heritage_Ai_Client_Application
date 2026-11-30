import React, { useState, useEffect, useRef, useCallback } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "../../components/ui/table";

const StreamingTable = ({
  columns,
  data,
  newEntries = [],
  onNewEntriesProcessed,
  enableStreaming = true,
  onLoadMore,
  hasMore,
  lastItemRef,
}) => {
  const [displayData, setDisplayData] = useState(data || []);
  const [animatingRows, setAnimatingRows] = useState(new Set());
  const outerRef = useRef(null);
  const processingTimeoutRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Update table when data changes
  useEffect(() => {
    if (data) setDisplayData(data);
  }, [data]);

  const getScrollEl = useCallback(() => {
    const root = outerRef.current;
    if (!root) return null;
    const tableEl = root.querySelector("table");
    if (!tableEl) return null;

    let node = tableEl.parentElement;
    while (node && node !== root.parentElement) {
      const overflowX = window.getComputedStyle(node).overflowX;
      const isScrollable = overflowX === "auto" || overflowX === "scroll";
      if (isScrollable && node.scrollWidth > node.clientWidth) {
        return node;
      }
      node = node.parentElement;
    }
    return tableEl.parentElement;
  }, []);

  const updateScrollState = useCallback(() => {
    const el = getScrollEl();
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 0);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, [getScrollEl]);

  useEffect(() => {
    const scrollEl = getScrollEl();
    updateScrollState();
    if (!scrollEl) return;

    scrollEl.addEventListener("scroll", updateScrollState);
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(scrollEl);
    window.addEventListener("resize", updateScrollState);

    return () => {
      scrollEl.removeEventListener("scroll", updateScrollState);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [displayData, getScrollEl, updateScrollState]);

  const scrollByAmount = (direction) => {
    const el = getScrollEl();
    if (!el) return;
    el.scrollBy({
      left: direction * Math.round(el.clientWidth * 0.75),
      behavior: "smooth",
    });
  };

  // Process new entries (push to top + animate)
  const processNewEntries = () => {
    if (newEntries.length === 0) return;

    const newRowIds = newEntries.map(
      (entry, index) => entry.id || entry._id || `new-${Date.now()}-${index}`
    );

    setDisplayData((prev) => [...newEntries, ...prev]);
    setAnimatingRows(new Set(newRowIds));

    // Clear animation after 1s
    setTimeout(() => setAnimatingRows(new Set()), 1000);

    // Clear new entries indicator after 5s
    clearTimeout(processingTimeoutRef.current);
    processingTimeoutRef.current = setTimeout(() => {
      onNewEntriesProcessed?.();
    }, 5000);
  };

  useEffect(() => {
    if (enableStreaming && newEntries.length > 0) {
      processNewEntries();
    }
  }, [newEntries, enableStreaming]);

  const getRowId = (row, index) => row.id || row._id || `row-${index}`;
  const isNewRow = (row, index) => animatingRows.has(getRowId(row, index));

  return (
    <div className="space-y-4">
      <div ref={outerRef} className="relative rounded-lg border border-gray-200 shadow-sm">
        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll table left"
            onClick={() => scrollByAmount(-1)}
            className="absolute left-1 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center h-8 w-8 rounded-full bg-white border border-gray-200 shadow-md text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        {canScrollRight && (
          <button
            type="button"
            aria-label="Scroll table right"
            onClick={() => scrollByAmount(1)}
            className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center h-8 w-8 rounded-full bg-white border border-gray-200 shadow-md text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
        <div className="max-h-[500px] overflow-y-auto" style={{ maxHeight: "300px" }}>
          <Table className="w-full border-separate border-spacing-0">
            <TableHeader>
              <TableRow className="border-b-2 border-gray-200">
                {columns.map((col) => (
                  <TableHead
                    key={col.key}
                    className="font-semibold text-gray-700 bg-gray-50 sticky top-0 z-10 text-left px-3 py-2"
                  >
                    {col.header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>

            <TableBody className="divide-y divide-gray-200 bg-white">
              {displayData.length > 0 ? (
                displayData.map((row, rowIndex) => {
                  if (rowIndex + 1 === displayData.length && hasMore) {
                    return (
                      <div
                        key="loading-more"
                        ref={lastItemRef}
                        style={{
                          textAlign: "center",
                          padding: "10px",
                        }}
                      >
                        Loading...
                      </div>
                    );
                  } else {
                    const rowId = getRowId(row, rowIndex);
                    const isAnimating = isNewRow(row, rowIndex);
                    return (
                      <TableRow
                        key={rowIndex}
                        className={`transition-all duration-700 ease-out ${
                          isAnimating
                            ? "bg-gradient-to-r from-blue-50 to-blue-25 animate-slideInFromTop"
                            : "hover:bg-gray-50"
                        }`}
                      >
                        {columns.map((col) => (
                          <TableCell key={col.key} className="px-3 py-2">
                            {col.render ? col.render(row) : row[col.key]}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  }
                })
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="text-center py-12 text-gray-400"
                  >
                    No records found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Animations */}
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

export default StreamingTable;
