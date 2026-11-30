import React, { useMemo, useState } from "react";
import moment from "moment";
import {
  Building2,
  MapPin,
  ChevronRight,
  Search,
  ArrowUpDown,
  ListChecks,
  Eye,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import {
  groupByBlock,
  groupByFloor,
  getIncidentCameraName,
} from "../helpers/unauth-aggregation";

const PAGE_SIZE = 9;

const EmptyState = ({ text }) => (
  <div className="flex flex-col items-center justify-center py-12 text-gray-400 col-span-full">
    <ListChecks className="h-10 w-10 mb-3 opacity-30" />
    <p className="text-sm">{text}</p>
  </div>
);

const LocationDrilldown = ({
  incidents,
  initialBlockKey,
  initialFloorKey,
  onExit,
  accent = "#2563EB",
  cameraField = "camera",
  cameraLookup = null,
  dateField = "logTime",
  action = { label: "View", icon: Eye, onAction: () => {} },
}) => {
  const [blockKey, setBlockKey] = useState(initialBlockKey || null);
  const [floorKey, setFloorKey] = useState(initialFloorKey || null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "date", dir: "desc" });
  const [page, setPage] = useState(1);

  const SORT_COLUMNS = useMemo(
    () => [
      { key: "date", label: "Date" },
      { key: "camera", label: "Camera" },
      { key: "location", label: "Location" },
    ],
    []
  );

  const blockGroups = useMemo(
    () => groupByBlock(incidents, cameraField, cameraLookup),
    [incidents, cameraField, cameraLookup]
  );

  const floorGroups = useMemo(
    () => (blockKey ? groupByFloor(incidents, blockKey, cameraField, cameraLookup) : []),
    [incidents, blockKey, cameraField, cameraLookup]
  );

  const currentBlock = blockGroups.find((b) => b.key === blockKey);
  const currentFloor = floorGroups.find((f) => f.key === floorKey);
  const floorIncidents = currentFloor?.incidents || [];

  const filteredIncidents = useMemo(() => {
    if (!search.trim()) return floorIncidents;
    const term = search.trim().toLowerCase();
    return floorIncidents.filter((incident) =>
      [
        getIncidentCameraName(incident, cameraField, cameraLookup),
        incident?.location,
        moment(incident?.[dateField]).format("DD/MM/YYYY, hh:mm A"),
      ]
        .filter(Boolean)
        .some((field) => field.toLowerCase().includes(term))
    );
  }, [floorIncidents, search, cameraField, cameraLookup, dateField]);

  const sortedIncidents = useMemo(() => {
    const list = [...filteredIncidents];
    const dir = sort.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      if (sort.key === "camera") {
        return (
          dir *
          getIncidentCameraName(a, cameraField, cameraLookup).localeCompare(
            getIncidentCameraName(b, cameraField, cameraLookup)
          )
        );
      }
      if (sort.key === "location") {
        return dir * (a?.location || "").localeCompare(b?.location || "");
      }
      return dir * (new Date(a?.[dateField]) - new Date(b?.[dateField]));
    });
    return list;
  }, [filteredIncidents, sort, cameraField, cameraLookup, dateField]);

  const totalPages = Math.max(1, Math.ceil(sortedIncidents.length / PAGE_SIZE));
  const pagedIncidents = sortedIncidents.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const toggleSort = (key) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
    setPage(1);
  };

  const crumbs = [
    {
      label: "All Locations",
      onClick: () => {
        setBlockKey(null);
        setFloorKey(null);
        setPage(1);
      },
    },
  ];
  if (currentBlock) {
    crumbs.push({
      label: currentBlock.label,
      onClick: currentFloor
        ? () => {
            setFloorKey(null);
            setPage(1);
          }
        : null,
    });
  }
  if (currentFloor) {
    crumbs.push({ label: currentFloor.label, onClick: null });
  }

  const ActionIcon = action?.icon || Eye;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Breadcrumb>
          <BreadcrumbList>
            {crumbs.map((crumb, i) => (
              <React.Fragment key={crumb.label + i}>
                {i > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem>
                  {i === crumbs.length - 1 || !crumb.onClick ? (
                    <BreadcrumbPage className="font-semibold">
                      {crumb.label}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <button
                        type="button"
                        onClick={crumb.onClick}
                        className="hover:text-gray-900"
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
        <Button variant="outline" size="sm" onClick={onExit}>
          View full incident list
        </Button>
      </div>

      {!blockKey && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {blockGroups.length === 0 ? (
            <EmptyState text="No incidents found." />
          ) : (
            blockGroups.map((b) => (
              <div
                key={b.key}
                className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <Building2
                    className="h-5 w-5 shrink-0"
                    style={{ color: accent }}
                  />
                  <div>
                    <p className="font-semibold text-gray-900">{b.label}</p>
                    <p className="text-xs text-gray-500">
                      {b.count} incident{b.count !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <Button
                  className="mt-auto gap-1.5"
                  style={{ background: accent }}
                  onClick={() => {
                    setBlockKey(b.key);
                    setPage(1);
                  }}
                >
                  View floors <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {blockKey && !floorKey && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {floorGroups.length === 0 ? (
            <EmptyState text="No incidents found on any floor of this block." />
          ) : (
            floorGroups.map((f) => (
              <div
                key={f.key}
                className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <MapPin className="h-5 w-5 shrink-0" style={{ color: accent }} />
                  <div>
                    <p className="font-semibold text-gray-900">{f.label}</p>
                    <p className="text-xs text-gray-500">
                      {f.count} incident{f.count !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <Button
                  className="mt-auto gap-1.5"
                  style={{ background: accent }}
                  onClick={() => {
                    setFloorKey(f.key);
                    setPage(1);
                  }}
                >
                  View incidents <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {blockKey && floorKey && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by camera or location"
                className="pl-8"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {SORT_COLUMNS.map((col) => (
                <Button
                  key={col.key}
                  size="sm"
                  variant={sort.key === col.key ? "default" : "outline"}
                  style={sort.key === col.key ? { background: accent } : undefined}
                  onClick={() => toggleSort(col.key)}
                  className="gap-1"
                >
                  {col.label} <ArrowUpDown className="h-3 w-3" />
                </Button>
              ))}
            </div>
          </div>

          {pagedIncidents.length === 0 ? (
            <EmptyState text="No incidents match this search." />
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {pagedIncidents.map((incident) => (
                <div
                  key={incident._id}
                  className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <span
                    className="text-gray-400 font-mono text-xs sm:w-28 truncate shrink-0"
                    title={incident._id}
                  >
                    {incident._id}
                  </span>
                  <div className="flex-1 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-gray-400">
                        Camera
                      </p>
                      <p className="text-gray-900">
                        {getIncidentCameraName(incident, cameraField, cameraLookup) || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-gray-400">
                        Location
                      </p>
                      <p className="text-gray-900">{incident?.location || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-gray-400">
                        Reported On
                      </p>
                      <p className="text-gray-900">
                        {moment(incident?.[dateField]).format("DD/MM/YYYY, hh:mm A")}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="flex items-center gap-1 text-blue-800 hover:underline text-xs shrink-0 self-start sm:self-center"
                    onClick={() => action?.onAction?.(incident)}
                  >
                    {action?.label || "View"} <ActionIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-gray-500">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LocationDrilldown;
