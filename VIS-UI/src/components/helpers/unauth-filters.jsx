import React, { useState, useEffect } from "react";
import CustomFilters from "../../core/custom-filters";
import SiAutocomplete from "../../core/si-autocomplete";
import {
  INCIDENT_STAGES,
  INCIDENT_STATUS,
  PAGE_LIMIT,
} from "../../utils/statusUtils";
import { Box } from "@mui/material";
import { Input } from "../ui/input";
import { invokeApi, HTTP_METHODS } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { normalizeLabel, toTitleCase } from "./unauth-aggregation";
import { useBranch, getCameraId } from "../../context/branch-context";
const UnauthFilters = ({
  loadData,
  setMainFilters,
  filter,
  setFiltersObject,
  onLocationSelect,
}) => {
  const { branchCameraIds } = useBranch();
  const [filterType, setFilterType] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [userList, setUserList] = useState([]);
  const [endDate, setEndDate] = useState("");
  const [cameraList, setCameraList] = useState([]);
  const [categoryList, setCategoryList] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);
  let userTimeout = null;

  const applyFilters = (filters) => {
    if (setFiltersObject) {
      setFiltersObject(filters);
    }
    if (filters.location) {
      const loc = filters.location?.value || filters.location;
      onLocationSelect?.(loc?.block, loc?.floor);
      return;
    }
    if (Object.keys(filters).length) {
      const payload = {};
      for (let key in filters) {
        if (typeof filters[key] === "object" && filters[key]?.value) {
          if (key === "ticketId") {
            payload["_id"] = filters[key].value;
          } else {
            payload[key] = filters[key].value;
          }
        } else {
          if (key === "createdAt") {
            payload["startDate"] = filters[key];
            if (endDate) {
              payload["endDate"] = endDate;
            }
          } else {
            payload[key] = filters[key];
          }
        }
      }
      if (setMainFilters) {
        setMainFilters(payload);
      }
      loadData({
        ...payload,
        sortBy: "-createdAt",
        limit: PAGE_LIMIT,
        page: filter?.page || 1,
      });
    } else {
      if (setMainFilters) {
        setMainFilters({});
      }

      loadData({
        sortBy: "-createdAt",
        limit: PAGE_LIMIT,
        page: filter?.page || 1,
      });
    }
  };
  const fetchCameras = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ALL_CAMERA}`)
      .then((res) => {
        if (!res.message) {
          const cameraOptions = res
            .filter((camera) => branchCameraIds.has(getCameraId(camera)))
            .map((camera) => ({
              label: camera.name,
              value: camera.id || camera._id,
            }));
          setCameraList(cameraOptions);
        }
      })
      .catch((err) => console.error("Failed to fetch cameras", err));
  };
  const fetchCategory = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.CATEGORY}`, null, {
      limit: 100,
      page: 1,
    })
      .then((res) => {
        if (!res.message) {
          const catOptions = res?.results?.map((cat) => ({
            label: cat.name,
            value: cat.id || cat._id,
          }));
          setCategoryList(catOptions);
        }
      })
      .catch((err) => console.error("Failed to fetch category", err));
  };
  const fetchLocations = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.ALL_CAMERA}`)
      .then((res) => {
        if (!res.message) {
          const seen = new Map();
          res
            .filter((camera) => branchCameraIds.has(getCameraId(camera)))
            .forEach((camera) => {
              if (!camera.block && !camera.floor) return;
              const blockKey = normalizeLabel(camera.block);
              const floorKey = normalizeLabel(camera.floor);
              const key = `${blockKey}::${floorKey}`;
              if (seen.has(key)) return;
              seen.set(key, {
                label: `${toTitleCase(camera.block) || "Unknown"} — ${
                  toTitleCase(camera.floor) || "Unknown"
                }`,
                value: { block: blockKey, floor: floorKey },
              });
            });
          setLocationOptions(Array.from(seen.values()));
        }
      })
      .catch((err) => console.error("Failed to fetch locations", err));
  };
  const filterTypes = [
    { label: "Filter by Date", value: "createdAt" },
    { label: "Filter by Camera", value: "cameraId" },
    { label: "Filter by Category", value: "category" },
    { label: "Filter by Location", value: "location" },
  ];
  const handleFilterValueChange = (event) => {
    setFilterValue(event.target.value);
  };
  const renderFilterInput = () => {
    switch (filterType) {
      case "cameraId":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={cameraList}
            placeholder="Search Camera"
          />
        );
      case "category":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={categoryList}
            placeholder="Search Category"
          />
        );
      case "location":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={locationOptions}
            placeholder="Search Block / Floor"
          />
        );
      case "createdAt":
        return (
          <Box sx={{ display: "flex", gap: "20px" }}>
            <div>
              <p style={{ margin: "0px", fontWeight: 500 }}>Start Date</p>
              <Input
                placeholder="Start Date"
                name="startDate"
                type="date"
                onChange={handleFilterValueChange}
                sx={{ mt: 1 }}
              />
            </div>
            <div>
              <p style={{ margin: "0px", fontWeight: 500 }}>End Date</p>
              <Input
                placeholder="End Date"
                name="endDate"
                type="date"
                onChange={(e) => setEndDate(e.target.value)}
                sx={{ mt: 1 }}
              />
            </div>
          </Box>
        );
      default:
        return null;
    }
  };
  useEffect(() => {
    if (filterType === "cameraId") {
      fetchCameras();
    }
    if (filterType === "category") {
      fetchCategory();
    }
    if (filterType === "location") {
      fetchLocations();
    }
  }, [filterType, branchCameraIds]);
  return (
    <div>
      <CustomFilters
        applyFilters={applyFilters}
        renderFilterInput={renderFilterInput}
        filterTypes={filterTypes}
        filterType={filterType}
        setFilterType={setFilterType}
        filterValue={filterValue}
        setFilterValue={setFilterValue}
      />
    </div>
  );
};

export default UnauthFilters;
