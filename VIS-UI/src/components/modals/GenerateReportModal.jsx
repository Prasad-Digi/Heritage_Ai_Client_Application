import React, { useState } from "react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Checkbox } from "../ui/checkbox";
import { Calendar } from "../ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Badge } from "../ui/badge";
import { CalendarIcon, Download, FileText } from "lucide-react";
import { cn } from "../../lib/utils";

export function GenerateReportModal({
  isOpen,
  onClose,
  onGenerate,
  reportType,
}) {
  const [reportConfig, setReportConfig] = useState({
    title: "",
    dateRange: "last-30-days",
    startDate: undefined,
    endDate: undefined,
    departments: [],
    includeCharts: true,
    includeDetails: true,
    includeSummary: true,
    format: "pdf",
    email: "",
    schedule: "none",
  });

  const [showStartCalendar, setShowStartCalendar] = useState(false);
  const [showEndCalendar, setShowEndCalendar] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const config = {
      ...reportConfig,
      type: reportType,
      generatedAt: new Date().toISOString(),
      id: `RPT-${Date.now()}`,
    };
    onGenerate(config);
    onClose();
    resetForm();
  };

  const resetForm = () => {
    setReportConfig({
      title: "",
      dateRange: "last-30-days",
      startDate: undefined,
      endDate: undefined,
      departments: [],
      includeCharts: true,
      includeDetails: true,
      includeSummary: true,
      format: "pdf",
      email: "",
      schedule: "none",
    });
  };

  const toggleDepartment = (dept) => {
    setReportConfig((prev) => ({
      ...prev,
      departments: prev.departments.includes(dept)
        ? prev.departments.filter((d) => d !== dept)
        : [...prev.departments, dept],
    }));
  };

  const departments = [
    "Engineering",
    "Manufacturing",
    "Security",
    "HR",
    "IT",
    "Executive",
  ];

  const getReportTitle = () => {
    switch (reportType) {
      case "attendance":
        return "Attendance Report";
      case "compliance":
        return "Compliance Report";
      case "incidents":
        return "Incidents Report";
      case "system":
        return "System Health Report";
      default:
        return "Custom Report";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Generate {getReportTitle()}</DialogTitle>
          <DialogDescription>
            Configure your report settings and generate a comprehensive analysis
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Report Configuration */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="dateRange">Date Range</Label>
              <Select
                value={reportConfig.dateRange}
                onValueChange={(value) =>
                  setReportConfig((prev) => ({ ...prev, dateRange: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="last-7-days">Last 7 Days</SelectItem>
                  <SelectItem value="last-30-days">Last 30 Days</SelectItem>
                  <SelectItem value="last-90-days">Last 90 Days</SelectItem>
                  <SelectItem value="this-month">This Month</SelectItem>
                  <SelectItem value="last-month">Last Month</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="format">Export Format</Label>
              <Select
                value={reportConfig.format}
                onValueChange={(value) =>
                  setReportConfig((prev) => ({ ...prev, format: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pdf">PDF</SelectItem>
                  <SelectItem value="excel">Excel (.xlsx)</SelectItem>
                  <SelectItem value="csv">CSV</SelectItem>
                  <SelectItem value="json">JSON</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Custom Date Range */}
          {reportConfig.dateRange === "custom" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Popover
                  open={showStartCalendar}
                  onOpenChange={setShowStartCalendar}
                >
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !reportConfig.startDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {reportConfig.startDate
                        ? reportConfig.startDate.toLocaleDateString()
                        : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={reportConfig.startDate}
                      onSelect={(date) => {
                        setReportConfig((prev) => ({
                          ...prev,
                          startDate: date,
                        }));
                        setShowStartCalendar(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Popover
                  open={showEndCalendar}
                  onOpenChange={setShowEndCalendar}
                >
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !reportConfig.endDate && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {reportConfig.endDate
                        ? reportConfig.endDate.toLocaleDateString()
                        : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={reportConfig.endDate}
                      onSelect={(date) => {
                        setReportConfig((prev) => ({ ...prev, endDate: date }));
                        setShowEndCalendar(false);
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          )}

          {/* Department Filter */}
          {(reportType === "attendance" || reportType === "compliance") && (
            <div className="space-y-3">
              <Label>Departments (leave empty for all)</Label>
              <div className="grid grid-cols-3 gap-2">
                {departments.map((dept) => (
                  <div key={dept} className="flex items-center space-x-2">
                    <Checkbox
                      id={dept}
                      checked={reportConfig.departments.includes(dept)}
                      onCheckedChange={() => toggleDepartment(dept)}
                    />
                    <Label htmlFor={dept} className="text-sm">
                      {dept}
                    </Label>
                  </div>
                ))}
              </div>
              {reportConfig.departments.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {reportConfig.departments.map((dept) => (
                    <Badge key={dept} variant="secondary">
                      {dept}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Report Content Options */}
          <div className="space-y-3">
            <Label>Report Content</Label>
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeSummary"
                  checked={reportConfig.includeSummary}
                  onCheckedChange={(checked) =>
                    setReportConfig((prev) => ({
                      ...prev,
                      includeSummary: !!checked,
                    }))
                  }
                />
                <Label htmlFor="includeSummary" className="text-sm">
                  Include Executive Summary
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeCharts"
                  checked={reportConfig.includeCharts}
                  onCheckedChange={(checked) =>
                    setReportConfig((prev) => ({
                      ...prev,
                      includeCharts: !!checked,
                    }))
                  }
                />
                <Label htmlFor="includeCharts" className="text-sm">
                  Include Charts and Graphs
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="includeDetails"
                  checked={reportConfig.includeDetails}
                  onCheckedChange={(checked) =>
                    setReportConfig((prev) => ({
                      ...prev,
                      includeDetails: !!checked,
                    }))
                  }
                />
                <Label htmlFor="includeDetails" className="text-sm">
                  Include Detailed Data
                </Label>
              </div>
            </div>
          </div>

          <DialogFooter className="space-x-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                handleSubmit(new Event("submit"));
              }}
            >
              <Download className="h-4 w-4 mr-2" />
              Generate & Download
            </Button>
            <Button type="submit">
              <FileText className="h-4 w-4 mr-2" />
              Generate Report
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
