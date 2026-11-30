"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./utils";
import { Button } from "./button";

function Calendar({
  className,
  mode = "single",
  selected,
  onSelect,
  disabled,
  initialFocus,
}) {
  const [currentMonth, setCurrentMonth] = React.useState(new Date());

  const today = new Date();
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  const startDate = new Date(firstDayOfMonth);
  startDate.setDate(startDate.getDate() - firstDayOfMonth.getDay());

  const days = [];
  const currentDate = new Date(startDate);

  for (let i = 0; i < 42; i++) {
    days.push(new Date(currentDate));
    currentDate.setDate(currentDate.getDate() + 1);
  }

  const isSelected = (date) => {
    if (!selected) return false;
    if (selected instanceof Date) {
      return date.toDateString() === selected.toDateString();
    }
    return false;
  };

  const isToday = (date) => {
    return date.toDateString() === today.toDateString();
  };

  const isCurrentMonth = (date) => {
    return date.getMonth() === month;
  };

  const handleDayClick = (date) => {
    if (disabled && disabled(date)) return;
    if (onSelect) {
      onSelect(date);
    }
  };

  const previousMonth = () => {
    setCurrentMonth(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1));
  };

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className={cn("p-3", className)}>
      <div className="flex flex-col gap-4">
        <div className="flex justify-center pt-1 relative items-center w-full">
          <Button
            variant="outline"
            size="sm"
            onClick={previousMonth}
            className="absolute left-1 size-7 bg-transparent p-0 opacity-50 hover:opacity-100"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <div className="text-sm font-medium">
            {monthNames[month]} {year}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={nextMonth}
            className="absolute right-1 size-7 bg-transparent p-0 opacity-50 hover:opacity-100"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <table className="w-full border-collapse space-x-1">
          <thead>
            <tr className="flex">
              {dayNames.map((day) => (
                <th
                  key={day}
                  className="text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 6 }).map((_, weekIndex) => (
              <tr key={weekIndex} className="flex w-full mt-2">
                {days
                  .slice(weekIndex * 7, (weekIndex + 1) * 7)
                  .map((date, dayIndex) => {
                    const isSelectedDay = isSelected(date);
                    const isTodayDay = isToday(date);
                    const isCurrentMonthDay = isCurrentMonth(date);
                    const isDisabled = disabled && disabled(date);

                    return (
                      <td
                        key={dayIndex}
                        className={cn(
                          "relative p-0 text-center text-sm focus-within:relative focus-within:z-20",
                          isSelectedDay && "bg-accent rounded-md"
                        )}
                      >
                        <Button
                          variant="ghost"
                          className={cn(
                            "size-8 p-0 font-normal",
                            isSelectedDay &&
                              "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                            isTodayDay &&
                              !isSelectedDay &&
                              "bg-accent text-accent-foreground",
                            !isCurrentMonthDay && "text-muted-foreground",
                            isDisabled && "text-muted-foreground opacity-50"
                          )}
                          onClick={() => handleDayClick(date)}
                          disabled={isDisabled}
                        >
                          {date.getDate()}
                        </Button>
                      </td>
                    );
                  })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export { Calendar };
