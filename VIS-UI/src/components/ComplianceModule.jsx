import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  Shield,
  Search,
  AlertTriangle,
  HardHat,
  Eye,
  Lock,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  MapPin,
  User,
  Camera,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";

export function ComplianceModule({ userRole }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [viewMode, setViewMode] = useState("violations");
  const [violations, setViolations] = useState([]);
  const [complianceRules, setComplianceRules] = useState([]);

  const loadViolations = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.VIOLATIONS}`).then(
      (res) => {
        if (!res.message) {
          setViolations(res.results || []);
        }
      }
    );
  };
  const loadRules = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.RULES}`).then((res) => {
      if (!res.message) {
        setComplianceRules(res.results || []);
      }
    });
  };
  const getSeverityColor = (severity) => {
    const sev = severity?.toLowerCase();
    switch (sev) {
      case "critical":
        return "bg-red-100 text-red-800 border-red-200";
      case "high":
        return "bg-orange-100 text-orange-800 border-orange-200";
      case "medium":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "low":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getStatusColor = (status) => {
    const sta = status?.toLowerCase();
    switch (sta) {
      case "detected":
        return "bg-red-100 text-red-800 border-red-200";
      case "reviewing":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "resolved":
        return "bg-green-100 text-green-800 border-green-200";
      case "false-positive":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getTypeIcon = (type) => {
    const ty = type.toLowerCase();
    switch (ty) {
      case "ppe":
        return <HardHat className="h-4 w-4" />;
      case "access":
        return <Lock className="h-4 w-4" />;
      case "safety":
        return <Shield className="h-4 w-4" />;
      case "behavioral":
        return <Eye className="h-4 w-4" />;
      default:
        return <AlertTriangle className="h-4 w-4" />;
    }
  };

  const getTypeColor = (type) => {
    const ty = type.toLowerCase();
    switch (ty) {
      case "ppe":
        return "bg-orange-100 text-orange-800";
      case "access":
        return "bg-red-100 text-red-800";
      case "safety":
        return "bg-yellow-100 text-yellow-800";
      case "behavioral":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const filteredViolations = violations.filter((violation) => {
    const matchesSearch =
      violation?.violation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      violation?.location?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (violation.employeeName &&
        violation.employeeName
          .toLowerCase()
          .includes(searchQuery.toLowerCase()));
    const matchesType = typeFilter === "all" || violation.type === typeFilter;
    const matchesStatus =
      statusFilter === "all" || violation.status === statusFilter;
    const matchesSeverity =
      severityFilter === "all" || violation.severity === severityFilter;

    return matchesSearch && matchesType && matchesStatus && matchesSeverity;
  });

  const statusCounts = {
    detected: violations.filter((v) => v.status === "detected").length,
    reviewing: violations.filter((v) => v.status === "reviewing").length,
    resolved: violations.filter((v) => v.status === "resolved").length,
    "false-positive": violations.filter((v) => v.status === "false-positive")
      .length,
  };

  const typeStats = {
    ppe: violations.filter((v) => v.type === "ppe").length,
    access: violations.filter((v) => v.type === "access").length,
    safety: violations.filter((v) => v.type === "safety").length,
    behavioral: violations.filter((v) => v.type === "behavioral").length,
  };

  useEffect(() => {
    if (viewMode === "rules") {
      loadRules();
    } else {
      loadViolations();
    }
  }, [viewMode]);
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">Compliance Management</h1>
          <p className="text-gray-600">
            AI-powered safety and compliance monitoring
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={viewMode === "violations" ? "default" : "outline"}
            onClick={() => setViewMode("violations")}
          >
            Violations
          </Button>
          <Button
            variant={viewMode === "rules" ? "default" : "outline"}
            onClick={() => setViewMode("rules")}
          >
            Rules
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Active Violations</p>
                <p className="text-xl text-gray-900">{statusCounts.detected}</p>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <TrendingDown className="h-3 w-3 text-green-500" />
                  -12% this week
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 rounded-lg">
                <HardHat className="h-4 w-4 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">PPE Violations</p>
                <p className="text-xl text-gray-900">{typeStats.ppe}</p>
                <p className="text-xs text-gray-500">Most common type</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle className="h-4 w-4 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Resolved Today</p>
                <p className="text-xl text-gray-900">{statusCounts.resolved}</p>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 text-green-500" />
                  +8% this week
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Shield className="h-4 w-4 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Compliance Rate</p>
                <p className="text-xl text-gray-900">94.2%</p>
                <p className="text-xs text-gray-500">Industry average: 89%</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {viewMode === "violations" ? (
        /* Violations View */
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <div>
                <CardTitle>Compliance Violations</CardTitle>
                <CardDescription>
                  AI-detected safety and compliance issues
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search violations..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 w-48"
                  />
                </div>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="ppe">PPE</SelectItem>
                    <SelectItem value="access">Access</SelectItem>
                    <SelectItem value="safety">Safety</SelectItem>
                    <SelectItem value="behavioral">Behavioral</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="detected">Detected</SelectItem>
                    <SelectItem value="reviewing">Reviewing</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="false-positive">
                      False Positive
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={severityFilter}
                  onValueChange={setSeverityFilter}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="Severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Severity</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Violation</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredViolations.map((violation) => (
                  <TableRow key={violation.id}>
                    <TableCell>
                      <div className="flex items-start gap-3">
                        <div className="flex items-center gap-2">
                          {getTypeIcon(violation.type)}
                          <div>
                            <p className="text-sm">{violation.violation}</p>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${getTypeColor(violation.type)} capitalize`}
                      >
                        {violation.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${getSeverityColor(
                          violation.severity
                        )} capitalize`}
                      >
                        {violation.severity}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {violation.employeeName ? (
                        <div className="flex items-center gap-1">
                          <User className="h-3 w-3 text-gray-400" />
                          <div>
                            <p className="text-sm">{violation.employeeName}</p>
                            <p className="text-xs text-gray-500">
                              {violation.employeeId}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-500">Unknown</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-gray-400" />
                        <div>
                          <p className="text-sm">{violation.location}</p>
                          <p className="text-xs text-gray-500">
                            {violation.cameraId}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${getStatusColor(
                          violation.status
                        )} capitalize`}
                      >
                        {violation.status.replace("-", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-gray-400" />
                        <span className="text-sm">
                          {new Date(violation.timestamp).toLocaleString()}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        /* Rules View */
        <Card>
          <CardHeader>
            <CardTitle>Compliance Rules</CardTitle>
            <CardDescription>
              AI detection rules and their performance metrics
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Locations</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Violations (30d)</TableHead>
                  <TableHead>Accuracy</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {complianceRules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {getTypeIcon(rule.type)}
                        <div>
                          <p className="text-sm">{rule.name}</p>
                          <p className="text-xs text-gray-500">
                            {rule.description}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${getTypeColor(rule.type)} capitalize`}
                      >
                        {rule.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {rule.locations.slice(0, 2).map((location) => (
                          <Badge
                            key={location}
                            variant="outline"
                            className="text-xs"
                          >
                            {location}
                          </Badge>
                        ))}
                        {rule.locations.length > 2 && (
                          <Badge variant="outline" className="text-xs">
                            +{rule.locations.length - 2} more
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          rule.active
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                        }
                      >
                        {rule.active ? "Active" : "In Active"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{rule.violations}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{rule.accuracy}%</span>
                        <div className="w-16 bg-gray-200 rounded-full h-1.5">
                          <div
                            className="bg-green-500 h-1.5 rounded-full"
                            style={{ width: `${rule.accuracy}%` }}
                          ></div>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
