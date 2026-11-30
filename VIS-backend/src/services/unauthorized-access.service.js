const httpStatus = require("http-status");
const ApiError = require("../utils/ApiError");
const { UnAuthorizedAccess, UnAuthorizedAccessCategory } = require("../models");

const queryUnauthorizedAccess = async (filter, options) => {
  const unauthorizedAccess = await UnAuthorizedAccess.paginate(filter, options);
  return unauthorizedAccess;
};

const getAllUnauthorizedAccess = async (filter) => {
  const unauthorizedAccess = await UnAuthorizedAccess.find(filter).populate(
    "camera category"
  );
  return unauthorizedAccess;
};

const assignUserUnauthorizedAccess = async (filter, body) => {
  const unauthorizedAccess = await UnAuthorizedAccess.findOneAndUpdate(
    {
      ...filter,
      archive: false,
    },
    {
      ...body,
    },
    { new: true }
  );
  if (!unauthorizedAccess) {
    throw new ApiError(httpStatus.NOT_FOUND, "Unauthorized Access not found");
  }
  return unauthorizedAccess;
};

const closeUnauthorizedAccess = async (filter, body) => {
  const unauthorizedAccess = await UnAuthorizedAccess.findOneAndUpdate(
    {
      ...filter,
      archive: false,
    },
    {
      ...body,
    },
    { new: true }
  );
  if (!unauthorizedAccess) {
    throw new ApiError(httpStatus.NOT_FOUND, "Unauthorized Access not found.");
  }
  return unauthorizedAccess;
};

const createUaCategory = async (body) => {
  const category = await UnAuthorizedAccessCategory.create(body);
  return category;
};

const modifyForExcel = (rows) => {
  const headers = ["Camera", "Location", "Date", "Category"];
  const allDataRows = rows.map((row) => ({
    Camera: row.camera?.name || "",
    Location: row.location || "",
    Date: new Date(row.logTime).toLocaleString() || "",
    // Time: row.time,
    Category: row.category?.name || "",
  }));

  return { headers, allDataRows };
};

const getUnauthorizedAccessStats = async (filter) => {
  // Max Issue Causing Location
  // Last 30 Days Issue Count
  // Total Number of Issues
  // Camera With most issue

  const { logTime, orgId, ...scope } = filter;
  const pipeline = [
    { $match: { ...scope, orgId, archive: false } },
    {
      $facet: {
        maxIssueLocation: [
          // {
          //   $match: {
          //     orgId: filter.orgId,
          //     archive: false,
          //   },
          // },
          {
            $group: {
              _id: "$location",
              count: { $sum: 1 },
            },
          },
          {
            $sort: {
              count: -1,
            },
          },
          {
            $limit: 1,
          },
          {
            $project: {
              _id: 0,
              location: "$_id",
              count: 1,
            },
          },
        ],
        lastMonthDaysIssueCount: [
          ...(logTime ? [{ $match: { logTime } }] : []),
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              count: 1,
            },
          },
        ],
        totalIssueCount: [
          {
            $count: "count",
          },
        ],
        cameraWithMostIssue: [
          {
            $group: {
              _id: "$camera",
              count: { $sum: 1 },
            },
          },
          {
            $sort: {
              count: -1,
            },
          },
          {
            $limit: 1,
          },
          {
            $lookup: {
              from: "cameras",
              localField: "_id",
              foreignField: "_id",
              as: "camera",
            },
          },
          {
            $unwind: "$camera",
          },
          {
            $project: {
              _id: 0,
              camera: "$camera.name",
              count: 1,
            },
          },
        ],
      },
    },
  ];
  const stats = await UnAuthorizedAccess.aggregate(pipeline);
  return stats;
};

module.exports = {
  queryUnauthorizedAccess,
  getAllUnauthorizedAccess,
  assignUserUnauthorizedAccess,
  closeUnauthorizedAccess,
  createUaCategory,
  modifyForExcel,
  getUnauthorizedAccessStats,
};
