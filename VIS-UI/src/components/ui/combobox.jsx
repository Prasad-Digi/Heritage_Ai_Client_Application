"use client";

import * as React from "react";
import { cn } from "../../lib/utils";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverAnchor } from "./popover";
import { findSimilarBranchName } from "../../context/branch-context";

export function Combobox({
  options = [],
  value,
  onChange,
  placeholder = "Type to search or add new...",
  emptyText = "No matches — keep typing to add it as new.",
  disabled = false,
  className,
}) {
  const [open, setOpen] = React.useState(false);
  const text = value || "";
  const trimmed = text.trim();

  const filtered = trimmed
    ? options.filter((opt) =>
        opt.label.toLowerCase().includes(trimmed.toLowerCase())
      )
    : options;

  const handleSelect = (opt) => {
    onChange(opt.label);
    setOpen(false);
  };

  const exactMatch = options.some(
    (opt) => opt.label.trim().toLowerCase() === trimmed.toLowerCase()
  );
  const similarExisting =
    !exactMatch && trimmed
      ? findSimilarBranchName(
          trimmed,
          options.map((opt) => opt.label)
        )
      : null;

  return (
    <div className="w-full">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <Input
            value={text}
            placeholder={placeholder}
            disabled={disabled}
            className={className}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setOpen(false);
                e.currentTarget.blur();
              }
              if (e.key === "Escape") setOpen(false);
            }}
          />
        </PopoverAnchor>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] p-1"
          align="start"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {filtered.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            <div className="max-h-[240px] overflow-y-auto">
              {filtered.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(opt)}
                  className={cn(
                    "w-full text-left px-2 py-1.5 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground",
                    opt.label.trim().toLowerCase() === trimmed.toLowerCase() &&
                      "bg-accent/50"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>

      {!disabled && trimmed && !exactMatch && (
        similarExisting ? (
          <p className="mt-1 text-xs text-amber-600">
            Did you mean <span className="font-medium">{similarExisting}</span>?{" "}
            <button
              type="button"
              className="underline hover:text-amber-700"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange(similarExisting)}
            >
              Use "{similarExisting}"
            </button>{" "}
            — or keep this to create "{trimmed}" as a new branch.
          </p>
        ) : (
          <p className="mt-1 text-xs text-blue-600">
            New branch: <span className="font-medium">{trimmed}</span> will be
            created.
          </p>
        )
      )}
    </div>
  );
}

export default Combobox;
