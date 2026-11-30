import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import { useSearchParams } from "react-router-dom";
import moment from "moment";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { getOfflineData, setOfflineData } from "../utils/offline-services";
import { fetchIncidentsForAggregation } from "../components/helpers/unauth-aggregation";

const BranchContext = createContext(undefined);

export const useBranch = () => {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    throw new Error("useBranch must be used within a BranchProvider");
  }
  return ctx;
};

export const getCameraId = (cameraOrRef) => {
  if (!cameraOrRef) return null;
  if (typeof cameraOrRef === "string") return cameraOrRef;
  return cameraOrRef.id || cameraOrRef._id || null;
};

export const normalizeBranchName = (name) =>
  typeof name === "string" ? name.trim().toLowerCase() : "";

const normalizeForSimilarity = (value) =>
  (value || "").trim().toLowerCase().replace(/[\s-]+/g, "");

// Plain Levenshtein edit distance — small and dependency-free, good enough
// for a "did you mean an existing branch?" typo hint. Not a fuzzy-search
// library, so don't reach for it outside that use case.
function editDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      curr[j] =
        a[i - 1] === b[j - 1]
          ? prev[j - 1]
          : 1 + Math.min(prev[j - 1], prev[j], curr[j - 1]);
    }
    prev = curr;
  }
  return prev[n];
}

export function findSimilarBranchName(input, existingNames) {
  const normInput = normalizeForSimilarity(input);
  if (!normInput) return null;
  let best = null;
  let bestDistance = Infinity;
  (existingNames || []).forEach((name) => {
    const normName = normalizeForSimilarity(name);
    if (!normName || normName === normInput) return;
    const isContainment =
      normName.includes(normInput) || normInput.includes(normName);
    const distance = editDistance(normInput, normName);
    if ((isContainment || distance <= 2) && distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  });
  return best;
}

export const isOpenIncidentStatus = (status) =>
  ["OPEN", "OPENED"].includes((status || "").toUpperCase());

const ALERT_WINDOW_DAYS = 30;

const STORAGE_KEY = "selectedBranch";

export const BranchProvider = ({ children }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [cameras, setCameras] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedBranch, setSelectedBranchState] = useState(null);
  const [openIncidents, setOpenIncidents] = useState([]);
  const [recentUnauthAlerts, setRecentUnauthAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(true);

  const fetchCameras = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.ALL_CAMERA}`
      );
      setCameras(Array.isArray(res) ? res : []);
    } catch (err) {
      console.error("Error fetching cameras for branch filter:", err);
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCameras();
  }, [fetchCameras]);

  const [branchMaster, setBranchMaster] = useState([]);

  const fetchBranchMaster = useCallback(async () => {
    try {
      const res = await invokeApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.ALL_BRANCHES}`
      );
      setBranchMaster(Array.isArray(res) ? res : []);
    } catch (err) {
      console.error("Error fetching branch master:", err);
    }
  }, []);

  useEffect(() => {
    fetchBranchMaster();
  }, [fetchBranchMaster]);

  const fetchAlertSources = useCallback(async () => {
    setAlertsLoading(true);
    try {
      const [incidents, unauth] = await Promise.all([
        fetchIncidentsForAggregation(
          { status: "OPENED" },
          { endpoint: REST_URLS.INCIDENT, pageSize: 100 }
        ),
        fetchIncidentsForAggregation(
          {
            startDate: moment()
              .subtract(ALERT_WINDOW_DAYS, "days")
              .format("YYYY-MM-DD"),
            endDate: moment().format("YYYY-MM-DD"),
          },
          { endpoint: REST_URLS.UNAUTH_ACCESS, pageSize: 200 }
        ),
      ]);
      setOpenIncidents(incidents);
      setRecentUnauthAlerts(unauth);
    } catch (err) {
      console.error("Error fetching branch alert counts:", err);
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlertSources();
  }, [fetchAlertSources]);

  const branches = useMemo(() => {
    const counts = new Map(); // normalized name -> { name, count }
    cameras.forEach((camera) => {
      const raw = typeof camera?.branch === "string" ? camera.branch.trim() : "";
      if (!raw) return;
      const key = raw.toLowerCase();
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { name: raw, count: 1 });
    });
    return Array.from(counts.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
  }, [cameras]);

  const findBranch = useCallback(
    (name) => {
      const normalized = normalizeBranchName(name);
      if (!normalized) return null;
      return (
        branches.find((b) => normalizeBranchName(b.name) === normalized) ||
        null
      );
    },
    [branches]
  );

  const persistSelection = useCallback(
    (name) => {
      setSelectedBranchState(name);
      if (name) setOfflineData(STORAGE_KEY, name);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (name) next.set("branch", name);
          else next.delete("branch");
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (isLoading) return;
    if (branches.length === 0) {
      if (selectedBranch !== null) persistSelection(null);
      return;
    }

    if (selectedBranch) {
      const stillValid = findBranch(selectedBranch);
      if (stillValid) {
        if (stillValid.name !== selectedBranch) persistSelection(stillValid.name);
        return;
      }
    }

    const fromUrl = findBranch(searchParams.get("branch"));
    const fromStorage = findBranch(getOfflineData(STORAGE_KEY));
    const resolved = fromUrl || fromStorage || branches[0];
    persistSelection(resolved.name);
  }, [branches, isLoading]);

  const setSelectedBranch = useCallback(
    (name) => {
      const match = findBranch(name);
      persistSelection(match ? match.name : (name || "").trim());
    },
    [findBranch, persistSelection]
  );

  const branchCameraIds = useMemo(() => {
    const ids = new Set();
    if (!selectedBranch) return ids;
    const normalizedSelected = normalizeBranchName(selectedBranch);
    cameras.forEach((camera) => {
      if (normalizeBranchName(camera?.branch) === normalizedSelected) {
        const id = getCameraId(camera);
        if (id) ids.add(id);
      }
    });
    return ids;
  }, [cameras, selectedBranch]);

  const cameraBranchById = useMemo(() => {
    const map = new Map();
    cameras.forEach((camera) => {
      const id = getCameraId(camera);
      const raw = typeof camera?.branch === "string" ? camera.branch.trim() : "";
      if (!id || !raw) return;
      map.set(id, raw);
    });
    return map;
  }, [cameras]);

  const branchAlertCounts = useMemo(() => {
    const counts = new Map();
    branches.forEach((b) =>
      counts.set(b.name, { incidents: 0, unauth: 0, total: 0 })
    );

    openIncidents.forEach((incident) => {
      if (!isOpenIncidentStatus(incident?.status)) return;
      const camId = getCameraId(incident?.relatedCamera);
      const branchName = camId && cameraBranchById.get(camId);
      const entry = branchName && counts.get(branchName);
      if (entry) {
        entry.incidents += 1;
        entry.total += 1;
      }
    });

    recentUnauthAlerts.forEach((record) => {
      const camId = getCameraId(record?.camera);
      const branchName = camId && cameraBranchById.get(camId);
      const entry = branchName && counts.get(branchName);
      if (entry) {
        entry.unauth += 1;
        entry.total += 1;
      }
    });

    return counts;
  }, [branches, cameraBranchById, openIncidents, recentUnauthAlerts]);

  const value = useMemo(
    () => ({
      cameras,
      branches,
      selectedBranch,
      setSelectedBranch,
      branchCameraIds,
      isLoading,
      isReady: !isLoading && branches.length === 0 ? true : !isLoading && !!selectedBranch,
      isEmpty: !isLoading && branches.length === 0,
      error,
      refetchCameras: fetchCameras,
      branchAlertCounts,
      alertsLoading,
      alertWindowDays: ALERT_WINDOW_DAYS,
      refetchAlerts: fetchAlertSources,
      branchMaster,
      refetchBranchMaster: fetchBranchMaster,
    }),
    [
      cameras,
      branches,
      selectedBranch,
      setSelectedBranch,
      branchCameraIds,
      isLoading,
      error,
      fetchCameras,
      branchAlertCounts,
      alertsLoading,
      fetchAlertSources,
      branchMaster,
      fetchBranchMaster,
    ]
  );

  return (
    <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
  );
};
