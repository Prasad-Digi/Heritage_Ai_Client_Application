import { REST_URLS } from "../../utils/endpoints";
import {
  fetchIncidentsForAggregation,
  fetchCameraLookup,
  groupByBlock,
  groupByFloor,
  groupByCategory,
} from "./unauth-aggregation";

export const INCIDENT_CAMERA_FIELD = "relatedCamera";

const INCIDENT_AGG_PAGE_SIZE = 100;

export const fetchIncidentsForIncidentAggregation = (params = {}) =>
  fetchIncidentsForAggregation(params, {
    endpoint: REST_URLS.INCIDENT,
    pageSize: INCIDENT_AGG_PAGE_SIZE,
  });

export const fetchIncidentCameraLookup = fetchCameraLookup;

export const groupIncidentsByBlock = (incidents, cameraLookup) =>
  groupByBlock(incidents, INCIDENT_CAMERA_FIELD, cameraLookup);

export const groupIncidentsByFloor = (incidents, blockKey, cameraLookup) =>
  groupByFloor(incidents, blockKey, INCIDENT_CAMERA_FIELD, cameraLookup);

export const groupIncidentsByCategory = (incidents) => groupByCategory(incidents);
