// Sidebar.jsx
import React from "react";
import {
  Home,
  Camera,
  AlertTriangle,
  Users,
  FileText,
  Settings,
  ShieldOff,
} from "lucide-react";
import { cn } from "../lib/utils";
import { Link, useLocation } from "react-router-dom";
import { useRealtime } from "../context/realtime-context";
import { useBranch } from "../context/branch-context";
import { BranchSwitcher } from "./BranchSwitcher";
import LOGO from "../../resources/icons/logo.png";
import { useMediaQuery } from "@mui/material";

export const navigationItems = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: Home,
    permissionKey: "dashboard",
    path: "/",
  },
  {
    id: "cameras",
    label: "Cameras",
    icon: Camera,
    permissionKey: "cameras",
    path: "/cameras",
  },
  {
    id: "incidents",
    label: "Incidents",
    icon: AlertTriangle,
    permissionKey: "incidents",
    path: "/incidents",
    badgeKey: "incidents",
  },
  {
    id: "unauth-access",
    label: "Unauthorized access",
    icon: ShieldOff,
    permissionKey: "incidents",
    path: "/unauth-access",
    badgeKey: "unauth",
  },
  {
    id: "attendance",
    label: "People Tracking",
    icon: Users,
    permissionKey: "attendance",
    path: "/attendance",
    badgeKey: "attendance",
  },
  {
    id: "reports",
    label: "Reports",
    icon: FileText,
    permissionKey: "reports",
    path: "/reports",
  },
  {
    id: "admin",
    label: "Administration",
    icon: Settings,
    permissionKey: "settings",
    path: "/admin",
  },
];

const BRANCH_SCOPED_BADGE_KEYS = {
  incidents: "incidents",
  unauth: "unauth",
};

export const getNavBadgeCount = (item, { unseenCounts, branchAlertCounts, selectedBranch }) => {
  if (!item.badgeKey) return 0;
  const alertField = BRANCH_SCOPED_BADGE_KEYS[item.badgeKey];
  if (alertField) {
    return branchAlertCounts?.get(selectedBranch)?.[alertField] || 0;
  }
  return unseenCounts?.[item.badgeKey] || 0;
};

export function Sidebar({ userRole }) {
  const location = useLocation();
  const { unseenCounts } = useRealtime();
  const { branchAlertCounts, selectedBranch } = useBranch();
  const isMobile = useMediaQuery("(max-width: 768px)");

  if (isMobile) return null;

  const accessibleItems = navigationItems.filter(
    (item) => userRole?.permissions?.[item.permissionKey] !== "NULL"
  );

  return (
    <div className="w-64 bg-white border-r border-gray-200 h-full flex flex-col">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <img src={LOGO} alt="Logo" className="w-10 h-10" />
          <div>
            <h1 className="text-lg font-semibold text-gray-900">VIS AI</h1>
            <p className="text-xs text-gray-500">Enterprise Security</p>
          </div>
        </div>
      </div>

      <BranchSwitcher />

      <nav className="flex-1 p-4 overflow-y-auto">
        <ul className="space-y-2">
          {accessibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            const unseenCount = getNavBadgeCount(item, {
              unseenCounts,
              branchAlertCounts,
              selectedBranch,
            });

            return (
              <li key={item.id}>
                <Link
                  to={item.path}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors relative",
                    isActive
                      ? "text-primary border border-[#bdcbea]"
                      : "text-gray-700 hover:bg-gray-50"
                  )}
                  style={{ background: isActive ? "#e3ecff82" : undefined }}
                >
                  <Icon
                    className={cn(
                      "w-5 h-5",
                      isActive ? "text-primary" : "text-gray-400"
                    )}
                  />
                  <span className="flex-1">{item.label}</span>
                  {unseenCount > 0 && (
                    <span
                      className="flex items-center justify-center min-w-[26px] min-h-[26px] text-sm font-semibold text-white bg-red-500 rounded-full"
                      style={{ minHeight: "20px", minWidth: "20px" }}
                    >
                      {unseenCount > 99 ? "99+" : unseenCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
