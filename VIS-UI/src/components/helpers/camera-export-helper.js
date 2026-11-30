import * as XLSX from "xlsx";

const formatDate = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const slugify = (value) =>
  value ? String(value).trim().replace(/\s+/g, "-") : "";

/**
 * @param {Array} cameras 
 * @param {Array<string>} scopeSegments 
 */
export function exportCamerasToExcel(cameras, scopeSegments = ["all"]) {
  if (!cameras || cameras.length === 0) return;

  const rows = cameras.map((camera) => ({
    Camera: camera.name || "",
    Branch: camera.branch || "",
    Block: camera.block || "",
    Floor: camera.floor || "",
    Site: camera.site || "",
    Location: camera.location || "",
    "IP Address": camera.ipAddress || "",
    Status: camera.status || "",
    Type: camera.cameraType || "",
    Resolution: camera.resolution || "",
    Tags: Array.isArray(camera.tags) ? camera.tags.join(", ") : "",
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Cameras");

  const scope = scopeSegments.map(slugify).filter(Boolean).join("_") || "all";
  const fileName = `camera-inventory_${scope}_${formatDate()}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}
