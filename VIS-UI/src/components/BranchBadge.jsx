import React from "react";
import { useBranch } from "../context/branch-context";

export function BranchBadge({ className = "text-gray-400" }) {
  const { selectedBranch } = useBranch();
  if (!selectedBranch) return null;
  return <span className={className}> · {selectedBranch}</span>;
}

export default BranchBadge;
