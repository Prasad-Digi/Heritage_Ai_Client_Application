import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  ChevronRight,
  Users,
  Camera as CameraIcon,
  Clock,
  MapPin,
  ArrowRight,
  Download,
  CalendarRange,
  Loader2,
  EyeIcon,
  Search,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import moment from "moment";
import * as XLSX from "xlsx";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  useBranch,
  getCameraId,
  normalizeBranchName,
} from "../../context/branch-context";

const ACCENT = "#1F5F5B";

const SHIFT_BOUNDARY_HOUR = 14;
const SHIFT_BOUNDARY_LABEL = "2 PM";

const PAGE_LIMIT = 200;
const MAX_PAGES = 500;


const RECENT_DETECTIONS_BATCH_SIZE = 15;

const EMPLOYEE_TABLE_SCROLL_HEIGHT = "480px";

const CARD_GRID_GAP = "2.5rem";
const CARD_PADDING = "1.75rem";
const CARD_GRID_MARGIN_BOTTOM = "3rem";

const TABLE_BOTTOM_PADDING = "1.5rem";

async function fetchAllPages(url, params) {
  let page = 1;
  let totalPages = 1;
  const all = [];
  do {
    const res = await invokeApi(HTTP_METHODS.GET, url, null, {
      ...params,
      page,
      limit: PAGE_LIMIT,
    });
    if (!res || res.message) break;
    all.push(...(res.results || []));
    totalPages = res.totalPages || 1;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);
  return all;
}

function applyFilters(events, { dateFrom, dateTo, shift }) {
  return events.filter((e) => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo && e.date > dateTo) return false;
    const hour = Number(e.time.split(":")[0]);
    if (shift === "morning" && hour >= SHIFT_BOUNDARY_HOUR) return false;
    if (shift === "evening" && hour < SHIFT_BOUNDARY_HOUR) return false;
    return true;
  });
}

function aggregateBlocks(events) {
  const map = new Map();
  events.forEach((e) => {
    if (!map.has(e.block)) {
      map.set(e.block, {
        block: e.block,
        visits: 0,
        firstTime: e.time,
        lastTime: e.time,
        floors: new Set(),
      });
    }
    const entry = map.get(e.block);
    entry.visits += 1;
    entry.floors.add(e.floor);
    if (e.time < entry.firstTime) entry.firstTime = e.time;
    if (e.time > entry.lastTime) entry.lastTime = e.time;
  });
  return [...map.values()]
    .map((e) => ({ ...e, floorCount: e.floors.size }))
    .sort((a, b) => a.block.localeCompare(b.block));
}

function aggregateFloors(events, block) {
  const map = new Map();
  events
    .filter((e) => e.block === block)
    .forEach((e) => {
      if (!map.has(e.floor)) {
        map.set(e.floor, {
          floor: e.floor,
          visits: 0,
          firstTime: e.time,
          lastTime: e.time,
          cameras: new Set(),
        });
      }
      const entry = map.get(e.floor);
      entry.visits += 1;
      entry.cameras.add(e.camera);
      if (e.time < entry.firstTime) entry.firstTime = e.time;
      if (e.time > entry.lastTime) entry.lastTime = e.time;
    });
  return [...map.values()]
    .map((e) => ({ ...e, cameraCount: e.cameras.size }))
    .sort((a, b) => a.floor.localeCompare(b.floor));
}

function leafEvents(events, block, floor) {
  return events
    .filter((e) => e.block === block && e.floor === floor)
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

async function fetchDepartments() {
  const results = await fetchAllPages(`${HOSTNAME}${REST_URLS.DEPARTMENT}`, {});
  return results.map((d) => ({ id: d.id || d._id, name: d.name }));
}

function buildDepartmentLookup(departments) {
  const map = new Map();
  (departments || []).forEach((d) => {
    if (d?.id) map.set(String(d.id), d.name || "");
  });
  return map;
}

function resolveDepartmentName(deptField, departmentLookup) {
  if (!deptField) return "";
  if (typeof deptField === "object") {
    const name = (deptField.name || "").toString().trim();
    if (name) return name;
    const id = deptField.id || deptField._id;
    return (departmentLookup?.get(String(id)) || "").toString().trim();
  }
  return (departmentLookup?.get(String(deptField)) || "").toString().trim();
}

async function fetchEmployees(departmentId, departmentLookup) {
  const results = await fetchAllPages(`${HOSTNAME}${REST_URLS.USER}`, {
    department: departmentId,
  });

  return results
    .filter((u) => {
      const deptId = u?.department?.id || u?.department?._id || u?.department;
      return !deptId || deptId === departmentId;
    })
    .map((u) => ({
      ...u,
      id: u.id || u._id,
      department:
        resolveDepartmentName(u.department, departmentLookup) ||
        u?.departmentName ||
        "",
    }));
}

async function fetchAllEmployeesGlobal(departmentLookup) {
  const results = await fetchAllPages(`${HOSTNAME}${REST_URLS.USER}`, {});
  return results.map((u) => ({
    ...u,
    id: u.id || u._id,
    department:
      resolveDepartmentName(u.department, departmentLookup) ||
      u?.departmentName ||
      "",
  }));
}

function buildEmployeeLookup(employees) {
  const map = new Map();
  (employees || []).forEach((e) => {
    map.set(String(e.id), {
      name: e.name,
      code: e.code,
      department: e.department,
    });
  });
  return map;
}

async function fetchCameraLookup() {
  const res = await invokeApi(
    HTTP_METHODS.GET,
    `${HOSTNAME}${REST_URLS.ALL_CAMERA}`
  );
  const map = new Map();
  if (Array.isArray(res)) {
    res.forEach((cam) => {
      const id = String(cam.id || cam._id || "");
      if (!id) return;
      map.set(id, {
        block: (cam.block || "").toString().trim(),
        floor: (cam.floor || "").toString().trim(),
        name: (cam.name || "").toString().trim(),
        ipAddress: (cam.ipAddress || "").toString().trim(),
      });
    });
  }
  return map;
}

function resolveCameraInfo(log, cameraLookup) {
  const camRef = log?.cameraId;
  const camObj = camRef && typeof camRef === "object" ? camRef : null;
  const camId = String(camObj?.id || camObj?._id || camRef || "");
  const looked = cameraLookup.get(camId);

  const block = (camObj?.block || looked?.block || "").toString().trim();
  const floor = (camObj?.floor || looked?.floor || "").toString().trim();
  const name = (camObj?.name || looked?.name || "").toString().trim();
  const ipAddress = (camObj?.ipAddress || looked?.ipAddress || "")
    .toString()
    .trim();

  return {
    block: block || "Unassigned",
    floor: floor || "Unassigned",
    camera: name || "Unknown Camera",
    cameraName: name,
    ipAddress,
  };
}

function resolveEmployeeInfo(log, employeeLookup, departmentLookup) {
  const userRef = log?.userId;
  const userObj = userRef && typeof userRef === "object" ? userRef : null;
  const employeeId = String(userObj?.id || userObj?._id || userRef || "");
  const looked = employeeLookup.get(employeeId);

  const name = (userObj?.name || looked?.name || "").toString().trim();
  const code = (userObj?.code || looked?.code || "").toString().trim();
  const department =
    resolveDepartmentName(userObj?.department, departmentLookup) ||
    looked?.department ||
    "";

  return {
    employeeId,
    name: name || "Unknown Employee",
    code,
    department,
  };
}

async function fetchEmployeeEvents(employee, cameraLookup, branchCameraIds) {
  const logs = await fetchAllPages(`${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`, {
    userId: employee.id,
    sortBy: "logTime",
  });

  return logs
    .filter((log) => {
      if (!log?.logTime) return false;
      const logUserId = log?.userId?.id || log?.userId?._id || log?.userId;
      if (logUserId && logUserId !== employee.id) return false;
      return branchCameraIds.has(getCameraId(log?.cameraId));
    })
    .map((log) => {
      const { block, floor, camera } = resolveCameraInfo(log, cameraLookup);
      const m = moment(log.logTime);
      return {
        employeeId: employee.id,
        location: log?.location || null,
        block,
        floor,
        camera,
        date: m.format("YYYY-MM-DD"),
        time: m.format("HH:mm"),
        capturedImage: log?.evidenceImage || null,
      };
    });
}

async function fetchRecentEmployeeDetectionsBatch({
  employeeLookup,
  cameraLookup,
  departmentLookup,
  branchCameraIds,
  seenEmployeeIds,
  startPage = 1,
  batchSize = RECENT_DETECTIONS_BATCH_SIZE,
}) {
  const rows = [];
  let page = startPage;
  let totalPages = 1;

  do {
    const res = await invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`,
      null,
      { sortBy: "-logTime", page, limit: PAGE_LIMIT }
    );
    if (!res || res.message) {
      page = totalPages + 1;
      break;
    }
    const logs = res.results || [];

    for (const log of logs) {
      if (!log?.logTime) continue;
      if (!branchCameraIds.has(getCameraId(log?.cameraId))) continue;
      const { employeeId, name, code, department } = resolveEmployeeInfo(
        log,
        employeeLookup,
        departmentLookup
      );
      if (!employeeId || seenEmployeeIds.has(employeeId)) continue;

      const { block, floor, camera, cameraName, ipAddress } = resolveCameraInfo(
        log,
        cameraLookup
      );
      const m = moment(log.logTime);
      seenEmployeeIds.add(employeeId);
      rows.push({
        employee: { id: employeeId, name, code, department },
        date: m.format("YYYY-MM-DD"),
        time: m.format("HH:mm"),
        block,
        floor,
        camera,
        cameraName,
        ipAddress,
        logType: log?.logType || null,
        location: log?.location || null,
        capturedImage: log?.evidenceImage || null,
      });

      if (rows.length >= batchSize) break;
    }

    totalPages = res.totalPages || 1;
    page += 1;
  } while (rows.length < batchSize && page <= totalPages && page <= MAX_PAGES);

  return {
    rows,
    nextPage: page,
    hasMore: page <= totalPages && page <= MAX_PAGES,
  };
}

const SEARCH_LOG_FETCH_LIMIT = 100;

async function fetchLatestLogForEmployee(employee, cameraLookup, branchCameraIds) {
  const res = await invokeApi(
    HTTP_METHODS.GET,
    `${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`,
    null,
    { userId: employee.id, sortBy: "-logTime", page: 1, limit: 1 }
  );
  const log = (res && !res.message && res.results?.[0]) || null;

  const inBranch =
    !!log?.logTime && branchCameraIds.has(getCameraId(log?.cameraId));

  if (!inBranch) {
    return {
      employeeId: employee.id,
      logType: null,
      date: "",
      time: "",
      location: null,
      cameraName: "",
      ipAddress: "",
      capturedImage: null,
    };
  }

  const { cameraName, ipAddress } = resolveCameraInfo(log, cameraLookup);
  const m = moment(log.logTime);
  return {
    employeeId: employee.id,
    logType: log?.logType || null,
    date: m.format("YYYY-MM-DD"),
    time: m.format("HH:mm"),
    location: log?.location || null,
    cameraName,
    ipAddress,
    capturedImage: log?.evidenceImage || null,
  };
}

async function fetchLatestLogsForEmployees(employees, cameraLookup, branchCameraIds) {
  const scoped = employees.slice(0, SEARCH_LOG_FETCH_LIMIT);
  const rows = await Promise.all(
    scoped.map((emp) => fetchLatestLogForEmployee(emp, cameraLookup, branchCameraIds))
  );
  const map = new Map();
  rows.forEach((row) => map.set(row.employeeId, row));
  return map;
}

export async function fetchTodaysTrackingStats(branchCameraIds) {
  const today = moment().format("YYYY-MM-DD");
  const cameraLookup = await fetchCameraLookup();

  const employeeIds = new Set();
  const blockCounts = new Map();
  let totalDetections = 0;

  let page = 1;
  let totalPages = 1;
  let reachedPast = false;

  do {
    const res = await invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`,
      null,
      { sortBy: "-logTime", page, limit: PAGE_LIMIT }
    );
    if (!res || res.message) break;
    const logs = res.results || [];

    for (const log of logs) {
      if (!log?.logTime) continue;
      const logDate = moment(log.logTime).format("YYYY-MM-DD");
      if (logDate < today) {
        reachedPast = true;
        break;
      }
      if (logDate !== today) continue;
      // Branch scoping applied once, here, at the raw-log level.
      if (!branchCameraIds.has(getCameraId(log?.cameraId))) continue;

      totalDetections += 1;

      const { employeeId } = resolveEmployeeInfo(log, new Map());
      if (employeeId) employeeIds.add(employeeId);

      const { block } = resolveCameraInfo(log, cameraLookup);
      blockCounts.set(block, (blockCounts.get(block) || 0) + 1);
    }

    totalPages = res.totalPages || 1;
    page += 1;
  } while (!reachedPast && page <= totalPages && page <= MAX_PAGES);

  let topFootfallBlock = "—";
  let topCount = 0;
  blockCounts.forEach((count, block) => {
    if (count > topCount) {
      topCount = count;
      topFootfallBlock = block;
    }
  });

  return {
    employeesTrackedToday: employeeIds.size,
    totalDetectionsToday: totalDetections,
    topFootfallBlock,
  };
}

async function fetchBlockVisitVolume(cameraLookup, dateFrom, dateTo, branchCameraIds) {
  const blockCounts = new Map();

  let page = 1;
  let totalPages = 1;
  let reachedPast = false;

  do {
    const res = await invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`,
      null,
      { sortBy: "-logTime", page, limit: PAGE_LIMIT }
    );
    if (!res || res.message) break;
    const logs = res.results || [];

    for (const log of logs) {
      if (!log?.logTime) continue;
      const logDate = moment(log.logTime).format("YYYY-MM-DD");
      if (logDate < dateFrom) {
        reachedPast = true;
        break;
      }
      if (logDate > dateTo) continue;
      if (!branchCameraIds.has(getCameraId(log?.cameraId))) continue;

      const { block } = resolveCameraInfo(log, cameraLookup);
      blockCounts.set(block, (blockCounts.get(block) || 0) + 1);
    }

    totalPages = res.totalPages || 1;
    page += 1;
  } while (!reachedPast && page <= totalPages && page <= MAX_PAGES);

  return [...blockCounts.entries()]
    .map(([block, visits]) => ({ block, visits }))
    .sort((a, b) => b.visits - a.visits);
}

function BlockVisitVolumeChart({
  data,
  loading,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  rangeLabel,
}) {
  const hasData = data.some((d) => d.visits > 0);
  const today = moment().format("YYYY-MM-DD");
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h3 className="text-sm font-semibold text-gray-900">
          Visit volume by block
        </h3>
        <div className="flex items-center gap-1.5">
          <CalendarRange className="h-3.5 w-3.5 text-gray-400" />
          <Input
            type="date"
            className="w-auto h-8 text-xs px-2"
            value={dateFrom}
            max={dateTo || today}
            onChange={(e) => onDateFromChange(e.target.value)}
          />
          <span className="text-xs text-gray-400">to</span>
          <Input
            type="date"
            className="w-auto h-8 text-xs px-2"
            value={dateTo}
            min={dateFrom || undefined}
            max={today}
            onChange={(e) => onDateToChange(e.target.value)}
          />
        </div>
      </div>
      <p className="text-[11px] text-gray-400 mb-4">
        Total camera readings recorded {rangeLabel}, rolled up by block.
      </p>
      {loading ? (
        <div className="h-56 flex items-center justify-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : !hasData ? (
        <div className="h-56 flex items-center justify-center text-sm text-gray-400">
          No tracking activity recorded {rangeLabel}.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={224}>
          <BarChart
            data={data}
            margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#E5E7EB" />
            <XAxis
              dataKey="block"
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={{ stroke: "#E5E7EB" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#6B7280" }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              width={28}
            />
            <RechartsTooltip
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                border: "1px solid #E5E7EB",
              }}
              formatter={(value) => [value, "Readings"]}
            />
            <Bar
              dataKey="visits"
              name="Readings"
              fill={ACCENT}
              radius={[3, 3, 0, 0]}
              maxBarSize={48}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

function displayLocation(event) {
  return (
    event.location ||
    `${event.camera} — Block ${event.block}, Floor ${event.floor}`
  );
}

function buildBlockDailyRows(events, employeeContext = {}) {
  const map = new Map();
  events.forEach((e) => {
    const key = `${e.block}|${e.date}`;
    if (!map.has(key)) {
      map.set(key, {
        block: e.block,
        date: e.date,
        start: e.time,
        end: e.time,
        count: 0,
      });
    }
    const row = map.get(key);
    row.count += 1;
    if (e.time < row.start) row.start = e.time;
    if (e.time > row.end) row.end = e.time;
  });
  return [...map.values()]
    .sort((a, b) => (a.block + a.date).localeCompare(b.block + b.date))
    .map((r) => ({
      ...employeeContext,
      Block: r.block,
      Floor: "All Floors",
      Camera: "All Cameras",
      Date: r.date,
      "Start Time": r.start,
      "End Time": r.end,
      Count: r.count,
    }));
}

function buildFloorDailyRows(events, block, employeeContext = {}) {
  const map = new Map();
  events
    .filter((e) => e.block === block)
    .forEach((e) => {
      const key = `${e.floor}|${e.date}`;
      if (!map.has(key)) {
        map.set(key, {
          floor: e.floor,
          date: e.date,
          start: e.time,
          end: e.time,
          count: 0,
        });
      }
      const row = map.get(key);
      row.count += 1;
      if (e.time < row.start) row.start = e.time;
      if (e.time > row.end) row.end = e.time;
    });
  return [...map.values()]
    .sort((a, b) => (a.floor + a.date).localeCompare(b.floor + b.date))
    .map((r) => ({
      ...employeeContext,
      Block: block,
      Floor: r.floor,
      Camera: "All Cameras",
      Date: r.date,
      "Start Time": r.start,
      "End Time": r.end,
      Count: r.count,
    }));
}

function buildEventRows(events, { block, floor } = {}, employeeContext = {}) {
  let scoped = events;
  if (block) scoped = scoped.filter((e) => e.block === block);
  if (floor) scoped = scoped.filter((e) => e.floor === floor);
  return [...scoped]
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map((e) => ({
      ...employeeContext,
      Block: e.block,
      Floor: e.floor,
      Camera: e.camera,
      Date: e.date,
      Time: e.time,
      "Captured Image": e.capturedImage || "N/A",
    }));
}

function addCapturedImageHyperlinks(worksheet, rows) {
  if (!rows.length) return;
  const colIndex = Object.keys(rows[0]).indexOf("Captured Image");
  if (colIndex === -1) return;
  rows.forEach((row, i) => {
    const url = row["Captured Image"];
    if (typeof url !== "string" || !url.startsWith("https")) return;
    const cellRef = XLSX.utils.encode_cell({ r: i + 1, c: colIndex });
    const cell = worksheet[cellRef];
    if (!cell) return;
    cell.l = { Target: url, Tooltip: "Open captured image" };
    cell.v = "View Image";
    cell.t = "s";
  });
}

const DAILY_COLS = [
  { wch: 18 }, // Employee
  { wch: 14 }, // Employee ID
  { wch: 14 }, // Department
  { wch: 14 }, // Branch
  { wch: 22 }, // Shift
  { wch: 8 }, // Block
  { wch: 10 }, // Floor
  { wch: 14 }, // Camera
  { wch: 12 }, // Date
  { wch: 12 }, // Start Time
  { wch: 12 }, // End Time
  { wch: 8 }, // Count
];
const EVENT_COLS = [
  { wch: 18 }, // Employee
  { wch: 14 }, // Employee ID
  { wch: 14 }, // Department
  { wch: 14 }, // Branch
  { wch: 22 }, // Shift
  { wch: 8 }, // Block
  { wch: 10 }, // Floor
  { wch: 14 }, // Camera
  { wch: 12 }, // Date
  { wch: 12 }, // Time
  { wch: 16 }, // Captured Image
];

function SectionHeading({ text, note }) {
  return (
    <div className="flex items-baseline justify-between mb-4">
      <h3 className="text-sm font-semibold text-gray-900">{text}</h3>
      {note && <span className="text-xs text-gray-500">{note}</span>}
    </div>
  );
}

function StatChip({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-1.5 text-xs text-gray-500">
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
      <span className="font-mono font-semibold text-gray-900">{value}</span>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="col-span-full text-center text-sm text-gray-500 bg-white border border-dashed border-gray-200 rounded-xl py-12">
      {text}
    </div>
  );
}

function LoadingRow({ text }) {
  return (
    <div className="col-span-full flex items-center justify-center gap-2 text-sm text-gray-500 py-12">
      <Loader2 className="h-4 w-4 animate-spin" />
      {text}
    </div>
  );
}

function CapturedImageCell({ url }) {
  if (!url || !url.startsWith("https")) {
    return <span className="text-xs text-gray-400">N/A</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger>
        <EyeIcon
          className="h-4 w-4 cursor-pointer"
          style={{ color: ACCENT }}
          onClick={() => window.open(url, "_blank")}
        />
      </TooltipTrigger>
      <TooltipContent onClick={() => window.open(url, "_blank")} className="p-1">
        <img src={url} alt="Snapshot" className="w-48 h-48 object-cover" />
      </TooltipContent>
    </Tooltip>
  );
}

function EmployeeLogsTable({
  rows,
  loading,
  emptyText,
  onRowClick,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) {
  const columnCount = 8;
  const observerRef = useRef(null);

  const lastRowRef = useCallback(
    (node) => {
      if (loading || loadingMore) return;
      if (observerRef.current) observerRef.current.disconnect();

      observerRef.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasMore && onLoadMore) {
          onLoadMore();
        }
      });

      if (node) observerRef.current.observe(node);
    },
    [loading, loadingMore, hasMore, onLoadMore]
  );

  const handleRowKeyDown = (e, row) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div className="rounded-lg border border-gray-200 shadow-sm overflow-hidden">
      <div
        className="overflow-auto"
        style={{ maxHeight: EMPLOYEE_TABLE_SCROLL_HEIGHT }}
      >
        <Table className="w-full border-separate border-spacing-0">
          <TableHeader>
            <TableRow className="border-b-2 border-gray-200">
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                User Name
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                Date
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                Time
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                Location
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                Related Camera
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-left px-3 py-2">
                IP Address
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 text-center px-3 py-2">
                Captured Image
              </TableHead>
              <TableHead className="font-semibold text-gray-700 bg-gray-50 px-3 py-2 w-8" />
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-gray-200 bg-white">
            {loading ? (
              <TableRow>
                <TableCell colSpan={columnCount} className="text-center py-12">
                  <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading…
                  </div>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="text-center py-12 text-gray-400"
                >
                  {emptyText}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row, i) => (
                <TableRow
                  key={row.employeeId}
                  ref={i === rows.length - 1 ? lastRowRef : undefined}
                  role="button"
                  tabIndex={0}
                  onClick={() => onRowClick(row)}
                  onKeyDown={(e) => handleRowKeyDown(e, row)}
                  className="cursor-pointer hover:bg-gray-50 focus:outline-none focus:bg-gray-50"
                >
                  <TableCell className="px-3 py-2 text-sm font-medium text-gray-900">
                    {row.name}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-sm font-mono">
                    {row.logsLoading ? "…" : row.date || "-"}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-sm font-mono">
                    {row.logsLoading ? "…" : row.time || "-"}
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
                      <span className="text-sm">
                        {row.logsLoading ? "…" : row.location || "-"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      <CameraIcon className="h-3 w-3 text-gray-400 shrink-0" />
                      <span className="text-sm">
                        {row.logsLoading ? "…" : row.cameraName || "-"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-sm">
                    {row.logsLoading ? "…" : row.ipAddress || "-"}
                  </TableCell>
                  <TableCell
                    className="px-3 py-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-center">
                      {row.logsLoading ? (
                        <span className="text-xs text-gray-400">…</span>
                      ) : (
                        <CapturedImageCell url={row.capturedImage} />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    <ChevronRight className="h-4 w-4 text-gray-400" />
                  </TableCell>
                </TableRow>
              ))
            )}
            {!loading && rows.length > 0 && loadingMore && (
              <TableRow>
                <TableCell colSpan={columnCount} className="text-center py-3">
                  <div className="flex items-center justify-center gap-2 text-xs text-gray-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading more…
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function EmployeeLocationTrail() {
  const { branchCameraIds, selectedBranch } = useBranch();
  const [topTab, setTopTab] = useState("employees");

  const [departments, setDepartments] = useState([]);
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [cameraLookup, setCameraLookup] = useState(null);

  const [department, setDepartment] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");

  const [allEmployeesGlobal, setAllEmployeesGlobal] = useState(null);
  const [loadingAllEmployees, setLoadingAllEmployees] = useState(true);
  const [recentDetectionRows, setRecentDetectionRows] = useState([]);
  const [loadingRecentDetections, setLoadingRecentDetections] = useState(false);
  const [loadingMoreRecentDetections, setLoadingMoreRecentDetections] =
    useState(false);
  const [recentDetectionsHasMore, setRecentDetectionsHasMore] = useState(true);
  const recentDetectionsSeenIds = useRef(new Set());
  const recentDetectionsNextPage = useRef(1);
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [searchResultsShownCount, setSearchResultsShownCount] = useState(
    RECENT_DETECTIONS_BATCH_SIZE
  );
  const [searchLogsByEmployee, setSearchLogsByEmployee] = useState(new Map());
  const [loadingSearchLogs, setLoadingSearchLogs] = useState(false);

  const [blockVisitVolume, setBlockVisitVolume] = useState([]);
  const [loadingBlockVisitVolume, setLoadingBlockVisitVolume] = useState(true);
  const todayStr = useMemo(() => moment().format("YYYY-MM-DD"), []);
  const [chartDateFrom, setChartDateFrom] = useState(todayStr);
  const [chartDateTo, setChartDateTo] = useState(todayStr);

  const handleChartDateFromChange = (value) => {
    if (!value) return;
    setChartDateFrom(value);
    if (chartDateTo && value > chartDateTo) setChartDateTo(value);
  };
  const handleChartDateToChange = (value) => {
    if (!value) return;
    setChartDateTo(value);
    if (chartDateFrom && value < chartDateFrom) setChartDateFrom(value);
  };

  const [employee, setEmployee] = useState(null);
  const [entryMode, setEntryMode] = useState("department");
  const [rawEvents, setRawEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  const [viewMode, setViewMode] = useState("drilldown");

  const [block, setBlock] = useState(null);
  const [floor, setFloor] = useState(null);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [shift, setShift] = useState("all");

  useEffect(() => {
    fetchDepartments().then((list) => {
      setDepartments(list);
      setLoadingDepartments(false);
      const deptLookup = buildDepartmentLookup(list);
      fetchAllEmployeesGlobal(deptLookup).then((employeesList) => {
        setAllEmployeesGlobal(employeesList);
        setLoadingAllEmployees(false);
      });
    });
    fetchCameraLookup().then(setCameraLookup);
  }, []);

  const departmentLookup = useMemo(
    () => buildDepartmentLookup(departments),
    [departments]
  );

  const isInSelectedBranch = useCallback(
    (emp) =>
      !selectedBranch ||
      normalizeBranchName(emp?.branch) === normalizeBranchName(selectedBranch),
    [selectedBranch]
  );

  const branchDepartmentEmployees = useMemo(
    () => employees.filter(isInSelectedBranch),
    [employees, isInSelectedBranch]
  );

  useEffect(() => {
    if (!cameraLookup || !chartDateFrom || !chartDateTo) return;
    setLoadingBlockVisitVolume(true);
    fetchBlockVisitVolume(cameraLookup, chartDateFrom, chartDateTo, branchCameraIds)
      .then(setBlockVisitVolume)
      .finally(() => setLoadingBlockVisitVolume(false));
  }, [cameraLookup, chartDateFrom, chartDateTo, branchCameraIds]);

  useEffect(() => {
    if (!cameraLookup || !allEmployeesGlobal) return;
    recentDetectionsSeenIds.current = new Set();
    recentDetectionsNextPage.current = 1;
    setLoadingRecentDetections(true);
    const employeeLookup = buildEmployeeLookup(allEmployeesGlobal);
    fetchRecentEmployeeDetectionsBatch({
      employeeLookup,
      cameraLookup,
      departmentLookup,
      branchCameraIds,
      seenEmployeeIds: recentDetectionsSeenIds.current,
      startPage: 1,
      batchSize: RECENT_DETECTIONS_BATCH_SIZE,
    })
      .then(({ rows, nextPage, hasMore }) => {
        setRecentDetectionRows(rows);
        recentDetectionsNextPage.current = nextPage;
        setRecentDetectionsHasMore(hasMore);
      })
      .finally(() => setLoadingRecentDetections(false));
  }, [cameraLookup, allEmployeesGlobal, departmentLookup, branchCameraIds]);

  const loadMoreRecentDetections = useCallback(() => {
    if (!cameraLookup || !allEmployeesGlobal) return;
    if (
      loadingRecentDetections ||
      loadingMoreRecentDetections ||
      !recentDetectionsHasMore
    )
      return;
    setLoadingMoreRecentDetections(true);
    const employeeLookup = buildEmployeeLookup(allEmployeesGlobal);
    fetchRecentEmployeeDetectionsBatch({
      employeeLookup,
      cameraLookup,
      departmentLookup,
      branchCameraIds,
      seenEmployeeIds: recentDetectionsSeenIds.current,
      startPage: recentDetectionsNextPage.current,
      batchSize: RECENT_DETECTIONS_BATCH_SIZE,
    })
      .then(({ rows, nextPage, hasMore }) => {
        setRecentDetectionRows((prev) => [...prev, ...rows]);
        recentDetectionsNextPage.current = nextPage;
        setRecentDetectionsHasMore(hasMore);
      })
      .finally(() => setLoadingMoreRecentDetections(false));
  }, [
    cameraLookup,
    allEmployeesGlobal,
    departmentLookup,
    branchCameraIds,
    loadingRecentDetections,
    loadingMoreRecentDetections,
    recentDetectionsHasMore,
  ]);

  const handleSwitchTab = (tab) => {
    setTopTab(tab);
    setDepartment(null);
    setEmployee(null);
    setBlock(null);
    setFloor(null);
    setEmployeeSearch("");
    setEmployeeQuery("");
  };

  const handleSelectDepartment = (dept) => {
    setDepartment(dept);
    setEmployeeSearch("");
    setEmployee(null);
    setRawEvents([]);
    setBlock(null);
    setFloor(null);
    setLoadingEmployees(true);
    fetchEmployees(dept.id, departmentLookup)
      .then(setEmployees)
      .finally(() => setLoadingEmployees(false));
  };

  const loadEmployeeEvents = async (emp) => {
    setBlock(null);
    setFloor(null);
    setLoadingEvents(true);
    try {
      const camMap = cameraLookup || (await fetchCameraLookup());
      if (!cameraLookup) setCameraLookup(camMap);
      const events = await fetchEmployeeEvents(emp, camMap, branchCameraIds);
      setRawEvents(events);
      const dates = events.map((e) => e.date).sort();
      setDateFrom(dates[0] || "");
      setDateTo(dates[dates.length - 1] || "");
      setShift("all");
    } finally {
      setLoadingEvents(false);
    }
  };

  useEffect(() => {
    if (!employee) return;
    loadEmployeeEvents(employee);
  }, [branchCameraIds]);

  const handleSelectEmployee = async (emp) => {
    setEntryMode("department");
    setEmployee(emp);
    setViewMode("drilldown");
    await loadEmployeeEvents(emp);
  };

  const handleSelectGlobalEmployee = async (emp) => {
    setEntryMode("employees");
    setDepartment(null);
    setEmployee(emp);
    setViewMode("timeline");
    await loadEmployeeEvents(emp);
  };

  const filteredEmployees = useMemo(() => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return branchDepartmentEmployees;
    return branchDepartmentEmployees.filter((emp) => {
      const name = (emp.name || "").toLowerCase();
      const code = (emp.code || "").toLowerCase();
      const id = (emp.id || "").toLowerCase();
      return name.includes(q) || code.includes(q) || id.includes(q);
    });
  }, [branchDepartmentEmployees, employeeSearch]);

  const globalSearchResults = useMemo(() => {
    const q = employeeQuery.trim().toLowerCase();
    if (!q || !allEmployeesGlobal) return [];
    return allEmployeesGlobal.filter((emp) => {
      const name = (emp.name || "").toLowerCase();
      const code = (emp.code || "").toLowerCase();
      const id = (emp.id || "").toLowerCase();
      return name.includes(q) || code.includes(q) || id.includes(q);
    });
  }, [allEmployeesGlobal, employeeQuery]);

  useEffect(() => {
    setSearchResultsShownCount(RECENT_DETECTIONS_BATCH_SIZE);
  }, [employeeQuery]);

  const pagedSearchResults = useMemo(
    () => globalSearchResults.slice(0, searchResultsShownCount),
    [globalSearchResults, searchResultsShownCount]
  );
  const searchResultsHasMore =
    searchResultsShownCount < globalSearchResults.length;
  const loadMoreSearchResults = useCallback(() => {
    setSearchResultsShownCount((prev) =>
      Math.min(prev + RECENT_DETECTIONS_BATCH_SIZE, globalSearchResults.length)
    );
  }, [globalSearchResults.length]);

  const searchLogsBranchRef = useRef(branchCameraIds);

  useEffect(() => {
    if (!cameraLookup || pagedSearchResults.length === 0) return;

    const branchChanged = searchLogsBranchRef.current !== branchCameraIds;
    searchLogsBranchRef.current = branchCameraIds;

    const missing = branchChanged
      ? pagedSearchResults
      : pagedSearchResults.filter((emp) => !searchLogsByEmployee.has(emp.id));
    if (missing.length === 0) return;

    const timeoutId = setTimeout(() => {
      setLoadingSearchLogs(true);
      fetchLatestLogsForEmployees(missing, cameraLookup, branchCameraIds)
        .then((newRows) =>
          setSearchLogsByEmployee((prev) =>
            branchChanged ? new Map(newRows) : new Map([...prev, ...newRows])
          )
        )
        .finally(() => setLoadingSearchLogs(false));
    }, 350);
    return () => clearTimeout(timeoutId);
  }, [pagedSearchResults, cameraLookup, searchLogsByEmployee, branchCameraIds]);

  const filteredEvents = useMemo(
    () => applyFilters(rawEvents, { dateFrom, dateTo, shift }),
    [rawEvents, dateFrom, dateTo, shift]
  );

  const timelineEvents = useMemo(
    () =>
      [...filteredEvents].sort((a, b) =>
        (a.date + a.time).localeCompare(b.date + b.time)
      ),
    [filteredEvents]
  );

  const blockData = useMemo(
    () => aggregateBlocks(filteredEvents),
    [filteredEvents]
  );
  const floorData = useMemo(
    () => (block ? aggregateFloors(filteredEvents, block) : []),
    [filteredEvents, block]
  );
  const cameraEvents = useMemo(
    () => (block && floor ? leafEvents(filteredEvents, block, floor) : []),
    [filteredEvents, block, floor]
  );

  const crumbs = [];
  if (topTab === "departments") {
    crumbs.push({
      label: "Departments",
      onClick: () => {
        setDepartment(null);
        setEmployee(null);
        setBlock(null);
        setFloor(null);
      },
    });
    if (department) {
      crumbs.push({
        label: department.name,
        onClick: () => {
          setEmployee(null);
          setBlock(null);
          setFloor(null);
        },
      });
    }
  } else {
    crumbs.push({
      label: "Employees",
      onClick: () => {
        setEmployee(null);
        setBlock(null);
        setFloor(null);
      },
    });
  }
  if (employee) {
    crumbs.push({
      label: employee.name,
      onClick: () => {
        setBlock(null);
        setFloor(null);
        setViewMode(entryMode === "employees" ? "timeline" : "drilldown");
      },
    });
  }
  if (viewMode === "timeline") {
    crumbs.push({ label: "Timeline", onClick: null });
  } else {
    if (block) crumbs.push({ label: `Block ${block}`, onClick: () => setFloor(null) });
    if (floor) crumbs.push({ label: `Floor ${floor}`, onClick: null });
  }

  const shiftLabel =
    shift === "all"
      ? "All Shifts"
      : shift === "morning"
      ? `Morning (before ${SHIFT_BOUNDARY_LABEL})`
      : `Evening (${SHIFT_BOUNDARY_LABEL} onward)`;

  const currentLevelEmpty =
    viewMode === "timeline"
      ? timelineEvents.length === 0
      : floor
      ? cameraEvents.length === 0
      : block
      ? floorData.length === 0
      : blockData.length === 0;

  const handleExport = () => {
    if (!employee) return;

    const employeeContext = {
      Employee: employee.name,
      "Employee ID": employee.code || employee.id,
      Department: department?.name || employee.department || "",
      Branch: selectedBranch || "",
      Shift: shiftLabel,
    };

    let rows;
    let sheetName;
    let pathParts;
    let cols = DAILY_COLS;
    let isEventLevel = false;

    if (viewMode === "timeline") {
      rows = buildEventRows(filteredEvents, {}, employeeContext);
      sheetName = "Timeline";
      pathParts = ["Timeline"];
      cols = EVENT_COLS;
      isEventLevel = true;
    } else if (floor) {
      rows = buildEventRows(filteredEvents, { block, floor }, employeeContext);
      sheetName = "Cameras";
      pathParts = [`Block${block}`, `Floor${floor}`, "Cameras"];
      cols = EVENT_COLS;
      isEventLevel = true;
    } else if (block) {
      rows = buildFloorDailyRows(filteredEvents, block, employeeContext);
      sheetName = "Floors";
      pathParts = [`Block${block}`, "Floors"];
    } else {
      rows = buildBlockDailyRows(filteredEvents, employeeContext);
      sheetName = "Blocks";
      pathParts = ["Blocks"];
    }

    const workbook = XLSX.utils.book_new();
    const dataSheet = XLSX.utils.json_to_sheet(rows);
    dataSheet["!cols"] = cols;
    if (isEventLevel) addCapturedImageHyperlinks(dataSheet, rows);
    XLSX.utils.book_append_sheet(workbook, dataSheet, sheetName);

    const employeeName = employee.name.replace(/\s+/g, "_");
    const branchSlug = (selectedBranch || "").trim().replace(/\s+/g, "-");
    const nameParts = [employeeName, branchSlug, ...pathParts].filter(Boolean);
    XLSX.writeFile(workbook, `${nameParts.join("_")}.xlsx`);
  };

  return (
    <div className="px-6 pb-8 space-y-8">
      <style>{`
        @keyframes eltStepIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .elt-step { animation: eltStepIn 260ms cubic-bezier(0.16, 1, 0.3, 1) both; }
        .elt-card { transition: border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease; box-sizing: border-box; }
        .elt-card:hover { border-color: ${ACCENT}; box-shadow: 0 4px 14px rgba(31,95,91,0.12); transform: translateY(-1px); }
        .elt-crumb-link { transition: background-color 140ms ease, color 140ms ease; }
        .elt-crumb-link:hover { background-color: #F3F4F6; color: #111827; }
        /* Belt-and-suspenders: guarantees card padding/left-alignment even
           if a global reset (e.g. "button { padding: 0; text-align: center; }")
           loads after Tailwind's utilities and would otherwise win. */
        button.elt-card { text-align: left; }
      `}</style>

      <Breadcrumb>
        <BreadcrumbList className="text-sm sm:text-base gap-2 sm:gap-3">
          {crumbs.map((crumb, i) => (
            <React.Fragment key={crumb.label + i}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {i === crumbs.length - 1 || !crumb.onClick ? (
                  <BreadcrumbPage className="px-2.5 py-1.5 font-semibold">
                    {crumb.label}
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="elt-crumb-link px-2.5 py-1.5 rounded-md hover:text-gray-900"
                    >
                      {crumb.label}
                    </button>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      {!department && !employee && (
        <div className="flex gap-1.5 p-1.5 bg-gray-100 rounded-lg w-fit">
          <Button
            size="sm"
            variant={topTab === "employees" ? "default" : "ghost"}
            onClick={() => handleSwitchTab("employees")}
            style={topTab === "employees" ? { background: ACCENT } : undefined}
            className="gap-1.5"
          >
            <Users className="h-3.5 w-3.5" /> Employees
          </Button>
          <Button
            size="sm"
            variant={topTab === "departments" ? "default" : "ghost"}
            onClick={() => handleSwitchTab("departments")}
            style={topTab === "departments" ? { background: ACCENT } : undefined}
            className="gap-1.5"
          >
            <Building2 className="h-3.5 w-3.5" /> Departments
          </Button>
        </div>
      )}

      {employee && (
        <div className="flex gap-1.5 p-1.5 bg-gray-100 rounded-lg w-fit">
          <Button
            size="sm"
            variant={viewMode === "drilldown" ? "default" : "ghost"}
            onClick={() => setViewMode("drilldown")}
            style={viewMode === "drilldown" ? { background: ACCENT } : undefined}
          >
            Drill-down
          </Button>
          <Button
            size="sm"
            variant={viewMode === "timeline" ? "default" : "ghost"}
            onClick={() => setViewMode("timeline")}
            style={viewMode === "timeline" ? { background: ACCENT } : undefined}
          >
            Timeline
          </Button>
        </div>
      )}

      {employee && (
        <div className="flex flex-wrap items-center gap-4 bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            <CalendarRange className="h-3.5 w-3.5" /> Date range
          </div>
          <Input
            type="date"
            className="w-auto"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <span className="text-xs text-gray-500">to</span>
          <Input
            type="date"
            className="w-auto"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
          />

          <div className="w-px h-6 bg-gray-200 mx-1" />

          <Select value={shift} onValueChange={setShift}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Shifts</SelectItem>
              <SelectItem value="morning">
                Morning (before {SHIFT_BOUNDARY_LABEL})
              </SelectItem>
              <SelectItem value="evening">
                Evening ({SHIFT_BOUNDARY_LABEL} onward)
              </SelectItem>
            </SelectContent>
          </Select>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={currentLevelEmpty}
            className="gap-1.5"
            style={{ borderColor: ACCENT, color: ACCENT }}
          >
            <Download className="h-3.5 w-3.5" /> Export as Excel
          </Button>
        </div>
      )}

      {/* ---------------- Employees tab (global, default view) ---------------- */}
      {topTab === "employees" && !employee && (
        <div key="elt-employees-home" className="elt-step space-y-6">
          <BlockVisitVolumeChart
            data={blockVisitVolume}
            loading={loadingBlockVisitVolume}
            dateFrom={chartDateFrom}
            dateTo={chartDateTo}
            onDateFromChange={handleChartDateFromChange}
            onDateToChange={handleChartDateToChange}
            rangeLabel={
              chartDateFrom === chartDateTo
                ? chartDateFrom === todayStr
                  ? "today"
                  : `on ${moment(chartDateFrom).format("MMM D, YYYY")}`
                : `from ${moment(chartDateFrom).format(
                    "MMM D, YYYY"
                  )} to ${moment(chartDateTo).format("MMM D, YYYY")}`
            }
          />

          <div>
            <div className="flex flex-wrap items-start justify-between gap-4 mb-7">
              <h3 className="text-sm font-semibold text-gray-900">
                {employeeQuery.trim() ? "Search results" : "Recently detected employees"}
              </h3>
              <div className="flex flex-col items-end gap-2">
                {!employeeQuery.trim() && !loadingRecentDetections && (
                  <span className="text-xs text-gray-500">
                    {recentDetectionRows.length === 0
                      ? "No detections"
                      : `Showing ${recentDetectionRows.length}`}
                  </span>
                )}
                {employeeQuery.trim() && !loadingAllEmployees && (
                  <span className="text-xs text-gray-500">
                    {globalSearchResults.length} match
                    {globalSearchResults.length !== 1 ? "es" : ""}
                  </span>
                )}
                <div className="relative" style={{ width: "18rem", maxWidth: "100%" }}>
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search employees by name..."
                    value={employeeQuery}
                    onChange={(e) => setEmployeeQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </div>
            <p className="text-[11px] text-gray-400 mb-5">
              {employeeQuery.trim()
                ? "Showing every employee matching your search, across all departments. Scroll for more"
                : "Click on an Employee to see full log or Search up a specific Employee"}
            </p>
            {employeeQuery.trim() ? (
              <EmployeeLogsTable
                loading={loadingAllEmployees}
                emptyText="No employees match your search."
                onRowClick={(row) => handleSelectGlobalEmployee(row.employee)}
                rows={pagedSearchResults.map((emp) => {
                  const log = searchLogsByEmployee.get(emp.id);
                  return {
                    employeeId: emp.id,
                    employee: emp,
                    name: emp.name,
                    date: log?.date,
                    time: log?.time,
                    location: log?.location,
                    cameraName: log?.cameraName,
                    ipAddress: log?.ipAddress,
                    capturedImage: log?.capturedImage,
                    logsLoading: loadingSearchLogs && !log,
                  };
                })}
                hasMore={searchResultsHasMore}
                onLoadMore={loadMoreSearchResults}
              />
            ) : (
              <EmployeeLogsTable
                loading={loadingRecentDetections}
                emptyText="No recent detections found."
                onRowClick={(row) => handleSelectGlobalEmployee(row.employee)}
                rows={recentDetectionRows.map((d) => ({
                  employeeId: d.employee.id,
                  employee: d.employee,
                  name: d.employee.name,
                  date: d.date,
                  time: d.time,
                  location: d.location,
                  cameraName: d.cameraName,
                  ipAddress: d.ipAddress,
                  capturedImage: d.capturedImage,
                }))}
                hasMore={recentDetectionsHasMore}
                loadingMore={loadingMoreRecentDetections}
                onLoadMore={loadMoreRecentDetections}
              />
            )}
          </div>
        </div>
      )}

      {/* ---------------- Departments tab (original funnel) ---------------- */}
      {topTab === "departments" && !department && (
        <div key="elt-department" className="elt-step">
          <SectionHeading text="Select a department" />
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 mt-4 py-2"
            style={{ gap: CARD_GRID_GAP, marginBottom: CARD_GRID_MARGIN_BOTTOM }}
          >
            {loadingDepartments ? (
              <LoadingRow text="Loading departments…" />
            ) : departments.length === 0 ? (
              <EmptyState text="No departments found." />
            ) : (
              departments.map((d) => (
                <button
                  key={d.id}
                  onClick={() => handleSelectDepartment(d)}
                  className="elt-card text-left bg-white border border-gray-200 rounded-xl shadow-sm"
                  style={{ padding: CARD_PADDING, textAlign: "left" }}
                >
                  <Users className="h-5 w-5" style={{ color: ACCENT }} />
                  <div className="mt-3 font-semibold text-gray-900">
                    {d.name}
                  </div>
                  <div className="text-xs text-gray-500 mt-1.5">
                    View tracked employees
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {topTab === "departments" && department && !employee && (
        <div key={`elt-employee-${department.id}`} className="elt-step">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-7">
            <h3 className="text-sm font-semibold text-gray-900">
              {department.name} — select an employee
            </h3>
            <div className="flex flex-col items-end gap-2">
              {!loadingEmployees && (
                <span className="text-xs text-gray-500">
                  {filteredEmployees.length} of {branchDepartmentEmployees.length}{" "}
                  shown
                </span>
              )}
              <div
                className="relative"
                style={{ width: "18rem", maxWidth: "100%" }}
              >
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search employees..."
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 py-2"
            style={{ gap: CARD_GRID_GAP, marginBottom: CARD_GRID_MARGIN_BOTTOM }}
          >
            {loadingEmployees ? (
              <LoadingRow text="Loading employees…" />
            ) : filteredEmployees.length === 0 ? (
              <EmptyState
                text={
                  employeeSearch
                    ? "No employees match your search."
                    : "No employees found in this department."
                }
              />
            ) : (
              filteredEmployees.map((emp) => (
                <button
                  key={emp.id}
                  onClick={() => handleSelectEmployee(emp)}
                  className="elt-card text-left bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col gap-2"
                  style={{ padding: CARD_PADDING, textAlign: "left" }}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-semibold text-gray-900">
                      {emp.name}
                    </div>
                    <ArrowRight className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-xs text-gray-500">
                    {emp.roleId?.name || "Employee"} ·{" "}
                    <span className="font-mono">{emp.code || emp.id}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* ---------------- Shared: Timeline (either entry point) ---------------- */}
      {employee && viewMode === "timeline" && (
        <div
          key={`elt-timeline-${employee.id}-${dateFrom}-${dateTo}-${shift}`}
          className="elt-step"
        >
          <SectionHeading
            text={`${employee.name} — timeline`}
            note={
              loadingEvents
                ? undefined
                : `${timelineEvents.length} event${
                    timelineEvents.length !== 1 ? "s" : ""
                  } in range`
            }
          />
          <div
            className="bg-white border border-gray-200 rounded-xl overflow-hidden"
            style={{ paddingBottom: TABLE_BOTTOM_PADDING }}
          >
            <div className="max-h-[560px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4 py-3">Date</TableHead>
                    <TableHead className="px-4 py-3">Time</TableHead>
                    <TableHead className="px-4 py-3">Location</TableHead>
                    <TableHead className="px-4 py-3 text-center">
                      Captured Image
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingEvents ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-10">
                        <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading tracking events…
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : timelineEvents.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-gray-500 py-10"
                      >
                        No events in this date range / shift.
                      </TableCell>
                    </TableRow>
                  ) : (
                    timelineEvents.map((e, i) => (
                      <TableRow key={`${e.date}-${e.time}-${i}`}>
                        <TableCell className="px-4 py-3.5 font-mono text-xs whitespace-nowrap">
                          {e.date}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 font-mono text-xs whitespace-nowrap">
                          {e.time}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm text-gray-700 whitespace-normal">
                          {displayLocation(e)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center justify-center">
                            <CapturedImageCell url={e.capturedImage} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Shared: Block -> Floor -> Camera drill-down ---------------- */}
      {employee && viewMode === "drilldown" && !block && (
        <div
          key={`elt-block-${employee.id}-${dateFrom}-${dateTo}-${shift}`}
          className="elt-step"
        >
          <SectionHeading
            text={`${employee.name} — blocks accessed`}
            note={
              loadingEvents
                ? undefined
                : `${blockData.length} block${
                    blockData.length !== 1 ? "s" : ""
                  } in range`
            }
          />
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 py-2"
            style={{ gap: CARD_GRID_GAP, marginBottom: CARD_GRID_MARGIN_BOTTOM }}
          >
            {loadingEvents ? (
              <LoadingRow text="Loading tracking events…" />
            ) : blockData.length === 0 ? (
              <EmptyState text="No events in this date range / shift." />
            ) : (
              blockData.map((b) => (
                <div
                  key={b.block}
                  className="elt-card bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col"
                  style={{ padding: CARD_PADDING, textAlign: "left" }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Building2 className="h-5 w-5 shrink-0" style={{ color: ACCENT }} />
                      <div>
                        <div className="font-semibold text-gray-900">
                          Block {b.block}
                        </div>
                        <div className="text-xs text-gray-500">
                          {b.floorCount} floor{b.floorCount !== 1 ? "s" : ""}{" "}
                          visited
                        </div>
                      </div>
                    </div>
                    <StatChip icon={Clock} label="Events" value={b.visits} />
                  </div>
                  <div className="text-sm text-gray-500 mt-6 mb-6">
                    First seen{" "}
                    <span className="font-mono font-semibold text-gray-900">
                      {b.firstTime}
                    </span>{" "}
                    · Last seen{" "}
                    <span className="font-mono font-semibold text-gray-900">
                      {b.lastTime}
                    </span>
                  </div>
                  <Button
                    className="mt-auto gap-1.5 h-11"
                    style={{ background: ACCENT }}
                    onClick={() => setBlock(b.block)}
                  >
                    View floors <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {employee && viewMode === "drilldown" && block && !floor && (
        <div
          key={`elt-floor-${block}-${dateFrom}-${dateTo}-${shift}`}
          className="elt-step"
        >
          <SectionHeading
            text={`Block ${block} — floors accessed`}
            note={`${floorData.length} floor${
              floorData.length !== 1 ? "s" : ""
            } in range`}
          />
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 py-2"
            style={{ gap: CARD_GRID_GAP, marginBottom: CARD_GRID_MARGIN_BOTTOM }}
          >
            {floorData.length === 0 ? (
              <EmptyState text="No events in this date range / shift." />
            ) : (
              floorData.map((f) => (
                <div
                  key={f.floor}
                  className="elt-card bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col"
                  style={{ padding: CARD_PADDING, textAlign: "left" }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <MapPin className="h-5 w-5 shrink-0" style={{ color: ACCENT }} />
                      <div>
                        <div className="font-semibold text-gray-900">
                          Floor {f.floor}
                        </div>
                        <div className="text-xs text-gray-500">
                          {f.cameraCount} camera{f.cameraCount !== 1 ? "s" : ""}{" "}
                          triggered
                        </div>
                      </div>
                    </div>
                    <StatChip icon={Clock} label="Events" value={f.visits} />
                  </div>
                  <div className="text-sm text-gray-500 mt-6 mb-6">
                    First seen{" "}
                    <span className="font-mono font-semibold text-gray-900">
                      {f.firstTime}
                    </span>{" "}
                    · Last seen{" "}
                    <span className="font-mono font-semibold text-gray-900">
                      {f.lastTime}
                    </span>
                  </div>
                  <Button
                    className="mt-auto gap-1.5 h-11"
                    style={{ background: ACCENT }}
                    onClick={() => setFloor(f.floor)}
                  >
                    View cameras <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {employee && viewMode === "drilldown" && block && floor && (
        <div
          key={`elt-camera-${floor}-${dateFrom}-${dateTo}-${shift}`}
          className="elt-step"
        >
          <SectionHeading
            text={`Block ${block} · Floor ${floor} — camera activity`}
            note={`${cameraEvents.length} event${
              cameraEvents.length !== 1 ? "s" : ""
            }`}
          />
          <div
            className="bg-white border border-gray-200 rounded-xl overflow-hidden"
            style={{ paddingBottom: TABLE_BOTTOM_PADDING }}
          >
            <div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4 py-3">Camera</TableHead>
                    <TableHead className="px-4 py-3">Date</TableHead>
                    <TableHead className="px-4 py-3">Time</TableHead>
                    <TableHead className="px-4 py-3 text-center">
                      Captured Image
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cameraEvents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-gray-500 py-10">
                        No events in this date range / shift.
                      </TableCell>
                    </TableRow>
                  ) : (
                    cameraEvents.map((e, i) => (
                      <TableRow key={`${e.camera}-${e.date}-${e.time}-${i}`}>
                        <TableCell className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <CameraIcon
                              className="h-3.5 w-3.5"
                              style={{ color: ACCENT }}
                            />
                            {e.camera}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 font-mono text-xs whitespace-nowrap">
                          {e.date}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 font-mono text-xs whitespace-nowrap">
                          {e.time}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center justify-center">
                            <CapturedImageCell url={e.capturedImage} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EmployeeLocationTrail;