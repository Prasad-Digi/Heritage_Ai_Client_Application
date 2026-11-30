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
import { useBranch, getCameraId } from "../../context/branch-context";
const IncidentFilters = ({
  loadData,
  setMainFilters,
  filter,
  setFiltersObject,
}) => {
  const { branchCameraIds } = useBranch();
  const [filterType, setFilterType] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [userList, setUserList] = useState([]);
  const [endDate, setEndDate] = useState("");
  const [cameraList, setCameraList] = useState([]);
  const [categoryList, setCategoryList] = useState([]);

  let userTimeout = null;

  const applyFilters = (filters) => {
    if (setFiltersObject) {
      setFiltersObject(filters);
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
  const filterTypes = [
    { label: "Filter by Status", value: "status" },
    { label: "Filter by Stage", value: "currentStage" },
    { label: "Filter by Date", value: "createdAt" },
    { label: "Filter by Camera", value: "cameraId" },
    { label: "Filter by Category", value: "category" },
  ];
  const handleFilterValueChange = (event) => {
    setFilterValue(event.target.value);
  };
  const renderFilterInput = () => {
    switch (filterType) {
      case "status":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={INCIDENT_STATUS}
            placeholder="Search Status "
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
      case "currentStage":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={INCIDENT_STAGES}
            placeholder="Search stage"
          />
        );
      case "cameraId":
        return (
          <SiAutocomplete
            onChange={setFilterValue}
            options={cameraList}
            placeholder="Search Camera"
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

export default IncidentFilters;
