const dayjs = require("dayjs");
const Incident = require("../models/incident.model");
const { Comment, Attachment, DailyAttendanceReport } = require("../models");

const createIncident = async (data) => {
  const incident = await Incident.create(data);
  return incident;
};

const queryIncidents = (filter, options) => Incident.paginate(filter, options);
const getById = (filter) =>
  Incident.findOne(filter)
    .populate("relatedCamera")
    .populate({
      path: "category",
      populate: {
        path: "parent",
      },
    });
const updateById = async (id, body) => {
  const doc = await Incident.findOne({ _id: id, orgId: body.orgId });
  if (!doc) return null;
  Object.assign(doc, body);
  return doc.save();
};
const removeById = async (id, orgId) => {
  await Incident.findOneAndDelete({ _id: id, orgId: orgId });
};

const dashboardStats = async (filter) => {
  // const now = dayjs();
  // const start = now.subtract(days, "day").toDate();
  // const prevStart = now.subtract(days * 2, "day").toDate();
  // const prevEnd = start;
  // const [current, previous] = await Promise.all([
  //   Incident.countDocuments({ orgId, occurredAt: { $gte: start } }),
  //   Incident.countDocuments({
  //     orgId,
  //     occurredAt: { $gte: prevStart, $lt: prevEnd },
  //   }),
  // ]);
  // const changePct = previous > 0 ? ((current - previous) / previous) * 100 : 0;
  // const recent = await Incident.find({ orgId })
  //   .sort({ occurredAt: -1 })
  //   .limit(5);
  // return { current, previous, changePct, recent };

  // const stageMap = {
  //   "Assignment & Acknowledgement": "Opened",
  //   "Investigation & Diagnosis": "Investigation",
  //   "Resolution & Recovery": "Resolved",
  //   "Closure & Review": "Closed",
  // };
  const counts = await Incident.aggregate([
    { $match: { ...filter } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        status: "$_id",
        count: 1,
      },
    },
  ]);
  return counts;
};

const camIncident = async (data) => {
  const incident = await Incident.create(data);
  return incident;
};

const addComment = async (data) => {
  const comment = await Comment.create(data);
  return comment;
};

const getCommentById = async (id) => {
  const comment = await Comment.find({ incidentId: id }).populate("createdBy");
  return comment;
};

const addAttachments = async (data) => {
  const comment = await Attachment.create(data);
  return comment;
};

const getAttachmentsById = async (id) => {
  const attachments = await Attachment.find({ incidentId: id });
  return attachments;
};

const getAllIncidentsByFilter = async (filter) => {
  const incidents = await Incident.find(filter);
  return incidents;
};

function formatDateToLocal(date) {
  if (!date) return "";
  const d = new Date(date);
  d.setHours(d.getHours() + 5);
  d.setMinutes(d.getMinutes() + 30);
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();
  return d;
}

function formatTimeToLocal(date) {
  if (!date) return "";
  const d = new Date(date);
  d.setHours(d.getHours() + 5);
  d.setMinutes(d.getMinutes() + 30);
  return d.toLocaleTimeString("en-IN", { hour12: true });
}

const modifyForExcel = (incidents) => {
  const headers = [
    "ID",
    "Org ID",
    "Title",
    "Type",
    "Severity",
    "Status",
    "Current Stage",
    "Location",
    "Related Camera",
    "Immediate Action Taken",
    "Tags",
    "Assignee",
    "Witness",
    "Description",
    "Occurred At Date",
    "Occurred At Time",
    "Created At Date",
    "Created At Time",
    "Updated At Date",
    "Updated At Time",
    // Stage info
    "Assignment To",
    "Acknowledged By",
    "Investigation By",
    "Root Cause",
    "Resolution By",
    "Resolution Summary",
    "Closure By",
    "Closure Approved By HOD",
  ];

  const allDataRows = incidents.map((incident) => {
    return {
      ID: incident.id,
      "Org ID": incident.orgId,
      Title: incident.title,
      Type: incident.type,
      Severity: incident.severity,
      Status: incident.status,
      "Current Stage": incident.currentStage,
      Location: incident.location,
      "Related Camera": incident.relatedCamera,
      "Immediate Action Taken": incident.immediateActionTaken,
      Tags: incident.tags?.join(", ") || "",
      Assignee: incident.assignee || "",
      Witness: incident.witness || "",
      Description: incident.description || "",
      "Occurred At Date": incident.occurredAt
        ? formatDateToLocal(incident.occurredAt)
        : "",
      "Occurred At Time": incident.occurredAt
        ? formatTimeToLocal(incident.occurredAt)
        : "",
      "Created At Date": incident.createdAt
        ? formatDateToLocal(incident.createdAt)
        : "",
      "Created At Time": incident.createdAt
        ? formatTimeToLocal(incident.createdAt)
        : "",
      "Updated At Date": incident.updatedAt
        ? formatDateToLocal(incident.updatedAt)
        : "",
      "Updated At Time": incident.updatedAt
        ? formatTimeToLocal(incident.updatedAt)
        : "",
      // Stage 1: Assignment
      "Assignment To": incident.stage1?.assignedTo?.userName || "",
      "Acknowledged By": incident.stage1?.acknowledgedBy?.userName || "",
      // Stage 2: Investigation
      "Investigation By": incident.stage2?.investigatedBy?.userName || "",
      "Root Cause": incident.stage2?.rootCause || "",
      // Stage 3: Resolution
      "Resolution By": incident.stage3?.resolvedBy?.userName || "",
      "Resolution Summary": incident.stage3?.resolutionSummary || "",
      // Stage 4: Closure
      "Closure By": incident.stage4?.closedBy?.userName || "",
      "Closure Approved By HOD": incident.stage4?.approvedByHOD ? "Yes" : "No",
    };
  });

  return { headers, allDataRows };
};

const months = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const weekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const monthlyPipeline = (year, orgId) => [
  {
    $match: {
      orgId,
      $expr: {
        $eq: [{ $year: "$occurredAt" }, year],
      },
    },
  },
  {
    $addFields: {
      month: { $month: "$occurredAt" },
    },
  },
  {
    $group: {
      _id: "$month",
      count: { $sum: 1 },
      closed: {
        $sum: {
          $cond: [{ $eq: ["$status", "CLOSED"] }, 1, 0],
        },
      },
    },
  },
  {
    $project: {
      _id: 1,
      count: 1,
      closed: 1,
    },
  },
  {
    $sort: { _id: 1 },
  },
];

const weeklyPipeline = (orgId) => {
  const now = new Date();

  // Get Monday of the current week
  const dayOfWeek = now.getDay(); // Sunday=0 ... Saturday=6
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // shift to Monday
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  // Get Sunday of the current week
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return [
    {
      $match: {
        orgId,
        occurredAt: { $gte: monday, $lte: sunday },
      },
    },
    {
      $addFields: {
        dayOfWeek: {
          // Mongo’s $dayOfWeek: Sunday=1 ... Saturday=7
          $dayOfWeek: "$occurredAt",
        },
      },
    },
    {
      $group: {
        _id: "$dayOfWeek",
        count: { $sum: 1 },
        closed: {
          $sum: { $cond: [{ $eq: ["$status", "CLOSED"] }, 1, 0] },
        },
      },
    },
    {
      $project: { _id: 1, count: 1, closed: 1 },
    },
    { $sort: { _id: 1 } },
  ];
};

const incidentReport = async (type, year, orgId) => {
  let pipeline = [];

  if (type === "MONTHLY") {
    pipeline = monthlyPipeline(year, orgId);
    const incidents = await Incident.aggregate(pipeline);
    const monthCounts = months
      .slice(1) // skip the empty first element
      .map((name, index) => ({
        month: name,
        count: 0,
        closed: 0,
      }));

    // Fill in actual counts from aggregation result
    incidents.forEach((doc) => {
      const index = doc._id - 1; // because months are 1–12
      if (index >= 0 && index < 12) {
        monthCounts[index].count = doc.count;
        monthCounts[index].closed = doc.closed;
      }
    });

    return monthCounts;
  }
  pipeline = weeklyPipeline(orgId);
  const incidents = await Incident.aggregate(pipeline);
  const weeklyCounts = weekDays.map((day) => ({
    day,
    count: 0,
    closed: 0,
  }));

  incidents.forEach((doc) => {
    // Shift Mongo’s Sunday(1) to end of array (index 6)
    let index = doc._id === 1 ? 6 : doc._id - 2;
    if (index >= 0 && index < 7) {
      weeklyCounts[index].count = doc.count;
      weeklyCounts[index].closed = doc.closed;
    }
  });
  return weeklyCounts;
};

const attendanceReport = async (orgId) => {
  // Start of today
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 7 days ago (previous 7 days excluding today)
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 7);

  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  const pipeline = [
    {
      $match: {
        orgId,
        createdAt: { $gte: startDate, $lt: today }, // exclude today
      },
    },
    {
      $addFields: {
        dayOfWeek: { $dayOfWeek: "$createdAt" }, // Sunday=1 ... Saturday=7
      },
    },
    {
      $group: {
        _id: "$dayOfWeek",
        present: { $sum: { $cond: [{ $eq: ["$status", "PRESENT"] }, 1, 0] } },
        late: { $sum: { $cond: [{ $eq: ["$status", "LATE"] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ["$status", "ABSENT"] }, 1, 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        dayOfWeek: "$_id",
        present: 1,
        late: 1,
        absent: 1,
      },
    },
  ];

  const data = await DailyAttendanceReport.aggregate(pipeline);

  // Build report for last 7 days
  const report = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i); // iterate from startDate → yesterday
    const dayIndex = d.getDay(); // 0=Sunday
    const dayName = days[dayIndex];

    // Find matching aggregated data
    const record = data.find((rec) => rec.dayOfWeek === dayIndex + 1); // Mongo Sunday=1
    report.push({
      day: dayName,
      present: record ? record.present : 0,
      late: record ? record.late : 0,
      absent: record ? record.absent : 0,
    });
  }

  return report;
};

module.exports = {
  createIncident,
  queryIncidents,
  getById,
  updateById,
  removeById,
  dashboardStats,
  camIncident,
  addComment,
  getCommentById,
  addAttachments,
  getAttachmentsById,
  getAllIncidentsByFilter,
  modifyForExcel,
  incidentReport,
  attendanceReport,
};
