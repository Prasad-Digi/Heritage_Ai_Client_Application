import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import StreamingTable from "../ui/streaming-table";
import { logsColumns } from "../helpers/attendance-helper";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { useRealtime } from "../../context/realtime-context";
import { useBranch, getCameraId } from "../../context/branch-context";

export function AttendanceLogs() {
  const [logs, setLogs] = useState([]);
  const [filters, setFilters] = useState({
    page: 1,
    limit: 50,
    sortBy: "-logTime",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const observer = useRef();

  const { branchCameraIds, selectedBranch, isReady } = useBranch();

  const {
    newAttendanceLogs,
    setScreenActive,
    clearNewAttendanceLogs,
    loadedLogIds,
  } = useRealtime();

  useEffect(() => {
    setScreenActive("attendance", true);
    return () => setScreenActive("attendance", false);
  }, []);

  const loadLogs = (page = 1, append = false) => {
    setIsLoading(true);
    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.ATTENDANCE_LOG}`,
      null,
      { ...filters, page, ...(selectedBranch && { branch: selectedBranch }) }
    )
      .then((res) => {
        if (res && !res.message) {
          res.results?.forEach((log) => {
            loadedLogIds.add(log.id || log._id);
          });

          const inBranchResults = (res.results || []).filter((log) =>
            branchCameraIds.has(getCameraId(log.cameraId))
          );

          setLogs((prev) =>
            append ? [...prev, ...inBranchResults] : inBranchResults
          );
          setTotalPages(res.totalPages || 1);
        }
      })
      .catch((err) => console.error("Failed to fetch logs", err))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (!isReady) return;
    setFilters((prev) => ({ ...prev, page: 1 }));
    loadLogs(1);
  }, [branchCameraIds, isReady]);

  const branchFilteredNewLogs = useMemo(
    () =>
      (newAttendanceLogs || []).filter((log) =>
        branchCameraIds.has(getCameraId(log.cameraId))
      ),
    [newAttendanceLogs, branchCameraIds]
  );

  const handleNewEntriesProcessed = useCallback(() => {
    if (newAttendanceLogs.length > 0) {
      const uniqueNewLogs = newAttendanceLogs.filter((log) => {
        const logId = log.id || log._id;
        if (loadedLogIds.has(logId)) {
          return false;
        }
        loadedLogIds.add(logId);
        return true;
      });
      const inBranchNewLogs = uniqueNewLogs.filter((log) =>
        branchCameraIds.has(getCameraId(log.cameraId))
      );
      if (inBranchNewLogs.length > 0) {
        setLogs((prev) => [...inBranchNewLogs, ...prev]);
      }
      clearNewAttendanceLogs();
    }
  }, [newAttendanceLogs, clearNewAttendanceLogs, loadedLogIds, branchCameraIds]);

  useEffect(() => {
    if (newAttendanceLogs.length > 0 && branchFilteredNewLogs.length === 0) {
      newAttendanceLogs.forEach((log) => loadedLogIds.add(log.id || log._id));
      clearNewAttendanceLogs();
    }
  }, [newAttendanceLogs, branchFilteredNewLogs, loadedLogIds, clearNewAttendanceLogs]);

  const lastItemRef = useCallback(
    (node) => {
      if (isLoading) return;
      if (observer.current) observer.current.disconnect();

      observer.current = new IntersectionObserver((entries) => {
        if (
          entries[0].isIntersecting &&
          filters.page < totalPages &&
          !isLoading
        ) {
          const nextPage = filters.page + 1;
          setFilters((prev) => ({ ...prev, page: nextPage }));
          loadLogs(nextPage, true);
        }
      });

      if (node) observer.current.observe(node);
    },
    [filters.page, totalPages, isLoading]
  );

  return (
    <div className="px-6">
      <StreamingTable
        columns={logsColumns()}
        data={logs}
        newEntries={branchFilteredNewLogs}
        onNewEntriesProcessed={handleNewEntriesProcessed}
        enableStreaming={true}
        hasMore={filters.page < totalPages}
        lastItemRef={lastItemRef}
        isLoading={isLoading}
      />
    </div>
  );
}

export default AttendanceLogs;
