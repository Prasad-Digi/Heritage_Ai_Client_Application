import React, { useState } from "react";
import { Building2, ChevronsUpDown, Check, RefreshCw } from "lucide-react";
import { cn } from "../lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useBranch } from "../context/branch-context";

export function BranchSwitcher() {
  const {
    branches,
    selectedBranch,
    setSelectedBranch,
    isLoading,
    isEmpty,
    error,
    refetchCameras,
    branchAlertCounts,
    alertWindowDays,
  } = useBranch();
  const [open, setOpen] = useState(false);

  const hasAlertsElsewhere = branches.some((b) => {
    if (
      (b.name || "").trim().toLowerCase() ===
      (selectedBranch || "").trim().toLowerCase()
    ) {
      return false;
    }
    return (branchAlertCounts?.get(b.name)?.total || 0) > 0;
  });

  if (isLoading) {
    return (
      <div className="px-4 pt-4 pb-2">
        <div className="w-full h-9 rounded-lg bg-gray-100 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={() => refetchCameras()}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Couldn't load branches — retry
        </button>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="px-4 pt-4 pb-2">
        <div className="px-3 py-2 text-xs text-gray-500 border border-dashed border-gray-200 rounded-lg">
          No branches yet. Add a camera with a branch.
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Switch branch"
            aria-expanded={open}
            className="relative w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-900 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="flex-1 text-left truncate">{selectedBranch}</span>
            {hasAlertsElsewhere && (
              <span
                aria-label="Other branches have open alerts"
                title="Other branches have open alerts"
                className="w-2 h-2 rounded-full bg-red-500 shrink-0"
              />
            )}
            <ChevronsUpDown className="w-4 h-4 text-gray-400 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-1">
          <ul role="listbox" aria-label="Branches">
            {branches.map((b) => {
              const isActive =
                b.name.trim().toLowerCase() ===
                (selectedBranch || "").trim().toLowerCase();
              const alertCounts = branchAlertCounts?.get(b.name) || {
                incidents: 0,
                unauth: 0,
                total: 0,
              };
              const alertCount = alertCounts.total;
              return (
                <li key={b.name}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      setSelectedBranch(b.name);
                      setOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center gap-2 px-2 py-2 text-sm rounded-md text-left hover:bg-gray-50 transition-colors",
                      isActive ? "text-primary" : "text-gray-700"
                    )}
                  >
                    <Check
                      className={cn(
                        "w-4 h-4 shrink-0",
                        isActive ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="flex-1 truncate">{b.name}</span>
                    {alertCount > 0 && (
                      <span
                        title={`${alertCounts.incidents} open incident${
                          alertCounts.incidents !== 1 ? "s" : ""
                        } + ${alertCounts.unauth} unauthorized-access alert${
                          alertCounts.unauth !== 1 ? "s" : ""
                        } (last ${alertWindowDays} days)`}
                        className="flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold text-white bg-red-500 rounded-full"
                      >
                        {alertCount > 99 ? "99+" : alertCount}
                      </span>
                    )}
                    <span className="text-xs text-gray-400">{b.count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}
