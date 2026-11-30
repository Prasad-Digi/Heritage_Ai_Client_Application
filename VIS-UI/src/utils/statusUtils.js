import {
  CheckCircle,
  XCircle,
  AlertCircle,
  Clock,
  WifiOff,
  Settings,
  UserCheck,
  UserX,
  TrendingUp,
  HardHat,
  Lock,
  Eye,
  Shield,
  AlertTriangle,
} from "lucide-react";

export const getSeverityColor = (severity) => {
  switch (severity) {
    case "critical":
      return "bg-red-100 text-red-800 border-red-200";
    case "high":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "medium":
      return "bg-yellow-100 text-yellow-800 border-yellow-200";
    case "low":
      return "bg-blue-100 text-blue-800 border-blue-200";
    default:
      return "bg-gray-100 text-gray-800 border-gray-200";
  }
};

export const getStatusColor = (status) => {
  switch (status) {
    case "online":
    case "present":
    case "resolved":
    case "active":
      return "bg-green-100 text-green-800 border-green-200";
    case "Active":
      return "bg-green-100 text-green-800 border-green-200";
    case "offline":
    case "absent":
    case "open":
    case "OPENED":
    case "detected":
      return "bg-red-100 text-red-800 border-red-200";
    case "maintenance":
    case "late":
    case "investigating":
    case "INVESTIGATING":
    case "reviewing":
      return "bg-yellow-100 text-yellow-800 border-yellow-200";
    case "error":
      return "bg-red-100 text-red-800 border-red-200";
    case "early-leave":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "Resolved":
    case "RESOLVED":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "overtime":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "closed":
      return "bg-red-100 text-red-800 border-red-200";
    case "Closed":
    case "CLOSED":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "false-positive":
      return "bg-gray-100 text-gray-800 border-gray-200";
    default:
      return "bg-gray-100 text-gray-800 border-gray-200";
  }
};

export const getStatusIcon = (status, type = "general") => {
  if (type === "camera") {
    switch (status) {
      case "online":
        return CheckCircle;
      case "offline":
        return WifiOff;
      case "maintenance":
        return Settings;
      case "error":
        return AlertCircle;
      default:
        return Clock;
    }
  }

  if (type === "incident") {
    switch (status) {
      case "OPENED":
        return XCircle;
      case "investigating":
        return AlertCircle;
      case "RESOLVED":
        return CheckCircle;
      case "CLOSED":
        return CheckCircle;
      default:
        return AlertTriangle;
    }
  }

  if (type === "attendance") {
    switch (status) {
      case "present":
        return UserCheck;
      case "absent":
        return UserX;
      case "late":
        return Clock;
      case "early-leave":
        return Clock;
      case "overtime":
        return TrendingUp;
      default:
        return Clock;
    }
  }

  // General status icons
  switch (status) {
    case "online":
    case "resolved":
    case "present":
      return CheckCircle;
    case "offline":
    case "absent":
    case "open":
      return XCircle;
    case "investigating":
    case "reviewing":
    case "maintenance":
      return AlertCircle;
    default:
      return Clock;
  }
};

export const getTypeColor = (type) => {
  switch (type) {
    case "security":
      return "bg-red-100 text-red-800";
    case "safety":
      return "bg-orange-100 text-orange-800";
    case "compliance":
      return "bg-purple-100 text-purple-800";
    case "technical":
      return "bg-blue-100 text-blue-800";
    case "ppe":
      return "bg-orange-100 text-orange-800";
    case "access":
      return "bg-red-100 text-red-800";
    case "behavioral":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

export const getTypeIcon = (type) => {
  switch (type) {
    case "ppe":
      return HardHat;
    case "access":
      return Lock;
    case "safety":
      return Shield;
    case "behavioral":
      return Eye;
    default:
      return AlertTriangle;
  }
};

export const getRoleColor = (role) => {
  const r = role?.toLowerCase();
  switch (r) {
    case "admin":
      return "bg-red-100 text-red-800";
    case "security operator":
      return "bg-blue-100 text-blue-800";
    case "hr":
      return "bg-green-100 text-green-800";
    case "it manager":
      return "bg-purple-100 text-purple-800";
    case "executive":
      return "bg-orange-100 text-orange-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
};

export const getRoleLabel = (role) => {
  switch (role) {
    case "admin":
      return "Administrator";
    case "security-operator":
      return "Security Operator";
    case "hr":
      return "HR Manager";
    case "it":
      return "IT Manager";
    case "executive":
      return "Executive";
    default:
      return role;
  }
};

export const formatPermission = (str) => {
  if (!str) return "";
  return str
    .replace(/([A-Z])/g, " $1") // insert space before capital letters
    .replace(/^./, (s) => s.toUpperCase()); // capitalize first letter
};
export const PAGE_LIMIT = 10;

export const hasPermission = (user, section, requiredRight) => {
  if (!user || !user.roleId || !user.roleId.permissions) return false;
  const userRight = user.roleId.permissions[section];

  if (!userRight || userRight === "NULL") return false;

  // If no specific right is requested, any non-NULL value counts as access
  if (!requiredRight) return true;

  // ADMIN covers all rights
  if (userRight === "ADMIN") return true;

  // Otherwise, exact match required
  return userRight === requiredRight;
};

export const APP_SECTIONS = {
  CAMERAS: "cameras",
  INCIDENTS: "incidents",
  // COMPLIANCE: "compliance",
  DASHBOARD: "dashboard",
  // MONITORING: "monitoring",
  ATTENDANCE: "attendance",
  REPORTS: "reports",
  // SYSTEMHEALTH: "systemHealth",
  SETTINGS: "settings",
  EXPORTDATA: "exportData",
};
export const USER_PERMISSIONS = {
  NULL: "NULL",
  READ: "READ",
  WRITE: "WRITE",
  ADMIN: "ADMIN",
};
export const convertCamelCaseToDisplayText = (txt) => {
  let strTmp = txt?.replace(/([a-z])([A-Z])/g, "$1 $2");
  if (strTmp && strTmp.length > 0) {
    strTmp = `${strTmp[0].toUpperCase()}${strTmp.slice(1)}`;
  }
  return strTmp;
};
export const convertToCamelCaseFromUnderScore = (str) => {
  return convertCamelCaseToDisplayText(
    (str || "").toLowerCase().replace(/_+([a-z])/g, (m, w) => w.toUpperCase())
  );
};
export const splitFileName = (fileName) => {
  const splits = fileName?.split("?");

  if (splits && splits.length > 0) {
    return splits[0];
  }
  return fileName;
};
export const getFileNameFromUrl = (url = "", letterCount = 15) => {
  // Split the URL by "/"
  const urlParts = url.split("/");

  // Get the last part (which is the file name)
  const fileNameWithQuery = urlParts[urlParts.length - 1];

  // Handle case where the file name may contain query parameters
  const fileName = decodeURIComponent(fileNameWithQuery.split("?")[0]);
  const firstTenLetters = fileName.substring(0, letterCount);
  return `${firstTenLetters} ${
    firstTenLetters.length < fileName.length ? "..." : ""
  }`;
};

export const getAvatarColor = (letter) => {
  const colorMap = {
    A: "#ed40a5", // Darker Light Red
    B: "#F06292", // Darker Light Pink
    C: "#BA68C8", // Darker Light Purple
    D: "#9575CD", // Darker Lavender
    E: "#7986CB", // Darker Light Indigo
    F: "#64B5F6", // Darker Light Blue
    G: "#4FC3F7", // Darker Sky Blue
    H: "#26C6DA", // Darker Light Cyan
    I: "#26A69A", // Darker Light Teal
    J: "#81C784", // Darker Light Green
    K: "#AED581", // Darker Pastel Lime
    L: "#DCE775", // Darker Light Yellow
    M: "#FFEE58", // Darker Pastel Yellow
    N: "#FFD54F", // Darker Light Amber
    O: "#FFB74D", // Darker Peach
    P: "#FF7043", // Darker Pastel Orange
    Q: "#c9785b", // Darker Soft Brown
    R: "#135b80", // Darker Very Light Grey
    S: "#17a1e6", // Darker Pastel Blue Grey
    T: "#05ddf7", // Darker Pale Cyan
    U: "#69ad1c", // Darker Pale Green
    V: "#f7a120", // Darker Pale Peach
    W: "#ff0505", // Darker Pale Lavender
    X: "#FFABAB", // Darker Light Coral
    Y: "#da05ff", // Darker Soft Mauve
    Z: "#ff031c", // Darker Soft Pink
  };

  return colorMap[letter?.toUpperCase()] || "#000000"; // Default to black
};

export const getFileExtensionFromUrl = (url = "") => {
  // Split the URL by "/"
  const urlParts = url.split("/");

  // Get the last part (which is the file name)
  const fileNameWithQuery = urlParts[urlParts.length - 1];

  // Handle case where the file name may contain query parameters
  const fileName = decodeURIComponent(fileNameWithQuery.split("?")[0]);

  // Get the file extension
  const fileExtension = fileName.split(".").pop().toLowerCase();

  return fileExtension;
};

export const INCIDENT_STATUS = [
  { label: "Open", value: "OPENED" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Closed", value: "CLOSED" },
  { label: "Investigation", value: "INVESTIGATING" },
];
export const INCIDENT_STAGES = [
  {
    label: "Assignment and Acknowledgement",
    value: "Assignment and Acknowledgement",
  },
  {
    label: "Investigation and Diagnosis",
    value: "Investigation and Diagnosis",
  },
  { label: "Resolution and Recovery", value: "Resolution and Recovery" },
  { label: "Closure and Review", value: "Closure and Review" },
];
