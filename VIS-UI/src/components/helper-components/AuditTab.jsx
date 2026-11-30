import React, { useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Input } from "../ui/input";
import { Search, FileText } from "lucide-react";
import CommonTable from "../ui/custom-table";
import moment from "moment";

export function AuditTab({ auditLogs }) {
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
  });

  // Filter logs by search
  const filteredLogs = auditLogs.filter(
    (log) =>
      log.userName.toLowerCase().includes(filters.search.toLowerCase()) ||
      log.action.toLowerCase().includes(filters.search.toLowerCase()) ||
      log.resource.toLowerCase().includes(filters.search.toLowerCase())
  );

  // Pagination logic
  const totalPages = Math.ceil(filteredLogs.length / filters.limit);
  const paginatedLogs = filteredLogs.slice(
    (filters.page - 1) * filters.limit,
    filters.page * filters.limit
  );

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === "search" ? 1 : prev.page,
    }));
  };

  const auditColumns = [
    {
      key: "userName",
      header: "User",
      render: (log) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-gray-400" />
          <span>{log.userName}</span>
        </div>
      ),
    },
    { key: "action", header: "Action", render: (log) => log.action },
    { key: "resource", header: "Resource", render: (log) => log.resource },
    {
      key: "timestamp",
      header: "Timestamp",
      render: (log) => moment(log.timestamp).format("DD/MM/YYYY hh:mm:ss a"),
    },
    { key: "ipAddress", header: "IP Address", render: (log) => log.ipAddress },
    { key: "status", header: "Status", render: (log) => log.status },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div>
            <CardTitle>Audit Log</CardTitle>
            <CardDescription>
              View system audit logs and user actions
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search logs..."
                value={filters.search}
                onChange={(e) => handleFilterChange("search", e.target.value)}
                className="pl-10 w-64"
              />
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <CommonTable
          columns={auditColumns}
          data={paginatedLogs}
          pageCount={totalPages}
          filters={filters}
          onChange={(page) => handleFilterChange("page", page)}
        />
      </CardContent>
    </Card>
  );
}
