import { convertToCamelCaseFromUnderScore } from "../../utils/statusUtils";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";

const FALLBACK_LABEL = "Unknown";

export function normalizeLabel(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

export function toTitleCase(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const getIncidentLocation = (
  incident,
  cameraField = "camera",
  cameraLookup = null
) => {
  const camRef = incident?.[cameraField];
  const camObj = camRef && typeof camRef === "object" ? camRef : null;
  const camId = camObj?._id || camObj?.id || (typeof camRef === "string" ? camRef : null);
  const looked = !camObj && camId && cameraLookup ? cameraLookup.get(String(camId)) : null;

  const rawBlock = camObj?.block || looked?.block;
  const rawFloor = camObj?.floor || looked?.floor;
  return {
    block: rawBlock ? toTitleCase(rawBlock) : FALLBACK_LABEL,
    floor: rawFloor ? toTitleCase(rawFloor) : FALLBACK_LABEL,
    blockKey: rawBlock ? normalizeLabel(rawBlock) : FALLBACK_LABEL,
    floorKey: rawFloor ? normalizeLabel(rawFloor) : FALLBACK_LABEL,
  };
};

export const getIncidentCameraName = (
  incident,
  cameraField = "camera",
  cameraLookup = null
) => {
  const camRef = incident?.[cameraField];
  const camObj = camRef && typeof camRef === "object" ? camRef : null;
  const camId = camObj?._id || camObj?.id || (typeof camRef === "string" ? camRef : null);
  const looked = !camObj && camId && cameraLookup ? cameraLookup.get(String(camId)) : null;
  return camObj?.name || looked?.name || "";
};

export const groupIncidents = (incidents, keyFn) => {
  const map = new Map();
  (incidents || []).forEach((incident) => {
    const entry = keyFn(incident);
    if (!entry?.key) return;
    if (!map.has(entry.key)) {
      map.set(entry.key, { key: entry.key, label: entry.label, count: 0, incidents: [] });
    }
    const bucket = map.get(entry.key);
    bucket.count += 1;
    bucket.incidents.push(incident);
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
};

export const groupByBlock = (incidents, cameraField = "camera", cameraLookup = null) =>
  groupIncidents(incidents, (incident) => {
    const { block, blockKey } = getIncidentLocation(incident, cameraField, cameraLookup);
    return { key: blockKey, label: block };
  });

export const groupByFloor = (
  incidents,
  blockKey,
  cameraField = "camera",
  cameraLookup = null
) =>
  groupIncidents(
    (incidents || []).filter(
      (incident) => getIncidentLocation(incident, cameraField, cameraLookup).blockKey === blockKey
    ),
    (incident) => {
      const { floor, floorKey } = getIncidentLocation(incident, cameraField, cameraLookup);
      return { key: floorKey, label: floor };
    }
  );

export const groupByCategory = (incidents) =>
  groupIncidents(incidents, (incident) => {
    const name = incident?.category?.name;
    if (!name) return null;
    return { key: name, label: convertToCamelCaseFromUnderScore(name) };
  });

export const groupByCamera = (incidents, cameraField = "camera", cameraLookup = null) =>
  groupIncidents(incidents, (incident) => {
    const camRef = incident?.[cameraField];
    const camObj = camRef && typeof camRef === "object" ? camRef : null;
    const camId = camObj?._id || camObj?.id || (typeof camRef === "string" ? camRef : null);
    const name = getIncidentCameraName(incident, cameraField, cameraLookup);
    if (!name && !camId) return null;
    return { key: camId || name, label: name || FALLBACK_LABEL };
  });

export const buildCameraLookup = (cameras) => {
  const map = new Map();
  (cameras || []).forEach((camera) => {
    const id = camera?._id || camera?.id;
    if (!id) return;
    map.set(String(id), {
      block: (camera?.block || "").toString().trim(),
      floor: (camera?.floor || "").toString().trim(),
      name: (camera?.name || "").toString().trim(),
    });
  });
  return map;
};

export const fetchCameraLookup = async () => {
  const res = await invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ALL_CAMERA}`);
  return buildCameraLookup(Array.isArray(res) ? res : []);
};

const AGG_PAGE_SIZE = 200;

export const fetchIncidentsForAggregation = async (
  params = {},
  { endpoint = REST_URLS.UNAUTH_ACCESS, pageSize = AGG_PAGE_SIZE } = {}
) => {
  const fetchPage = (page) =>
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${endpoint}`, null, {
      ...params,
      page,
      limit: pageSize,
      sortBy: "-createdAt",
    });

  const first = await fetchPage(1);
  if (first?.message) return [];

  const results = [...(first?.results || [])];
  const totalPages = first?.totalPages || 1;

  if (totalPages > 1) {
    const remainingPageNumbers = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
    const remainingResponses = await Promise.all(remainingPageNumbers.map(fetchPage));
    remainingResponses.forEach((res) => {
      if (!res?.message) results.push(...(res?.results || []));
    });
  }

  return results;
};
