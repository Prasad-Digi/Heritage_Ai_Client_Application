const UNASSIGNED_LABEL = "Unassigned";

export function matchesCameraFilters(camera, { search, status } = {}) {
  const term = (search || "").trim().toLowerCase();
  const matchesSearch =
    !term ||
    [camera.name, camera.location, camera.block, camera.floor, camera.site]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(term));

  const matchesStatus = !status || status === "all" || camera.status === status;

  return matchesSearch && matchesStatus;
}

export function getCameraBranchLabel(camera) {
  const branch = typeof camera?.branch === "string" ? camera.branch.trim() : "";
  return branch || UNASSIGNED_LABEL;
}

export function groupCamerasByBranch(cameras) {
  const groups = (cameras || []).reduce((acc, camera) => {
    const branch = getCameraBranchLabel(camera);
    if (!acc[branch]) {
      acc[branch] = {
        branch,
        cameras: [],
        online: 0,
        offline: 0,
        maintenance: 0,
      };
    }
    acc[branch].cameras.push(camera);
    if (camera.status === "online") acc[branch].online += 1;
    else if (camera.status === "offline") acc[branch].offline += 1;
    else if (camera.status === "maintenance") acc[branch].maintenance += 1;
    return acc;
  }, {});

  return Object.values(groups).sort((a, b) => a.branch.localeCompare(b.branch));
}

export function groupCamerasByBlock(cameras) {
  const groups = (cameras || []).reduce((acc, camera) => {
    const block = camera.block || UNASSIGNED_LABEL;
    if (!acc[block]) {
      acc[block] = {
        block,
        cameras: [],
        online: 0,
        offline: 0,
        maintenance: 0,
      };
    }
    acc[block].cameras.push(camera);
    if (camera.status === "online") acc[block].online += 1;
    else if (camera.status === "offline") acc[block].offline += 1;
    else if (camera.status === "maintenance") acc[block].maintenance += 1;
    return acc;
  }, {});

  return Object.values(groups).sort((a, b) => a.block.localeCompare(b.block));
}

export function groupCamerasByFloor(cameras) {
  const groups = (cameras || []).reduce((acc, camera) => {
    const floor = camera.floor || UNASSIGNED_LABEL;
    if (!acc[floor]) {
      acc[floor] = { floor, cameras: [] };
    }
    acc[floor].cameras.push(camera);
    return acc;
  }, {});

  return Object.values(groups).sort((a, b) =>
    a.floor.localeCompare(b.floor, undefined, { numeric: true })
  );
}

export { UNASSIGNED_LABEL };
