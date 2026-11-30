import React, { useState } from "react";
import { Bell, LogOut, Menu, User } from "lucide-react";
import { Button } from "./ui/button";
import { Drawer, IconButton, Box } from "@mui/material";
import { navigationItems, Sidebar, getNavBadgeCount } from "./Sidebar";
import LOGO from "../../resources/icons/logo.png";
import { useMediaQuery } from "@mui/material";
import { Link } from "react-router-dom";
import { cn } from "./ui/utils";
import { useRealtime } from "../context/realtime-context";
import { useBranch } from "../context/branch-context";

export function TopBar({ user, onLogout }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isMobile = useMediaQuery("(max-width: 768px)");
  const { unseenCounts } = useRealtime();
  const { branchAlertCounts, selectedBranch } = useBranch();

  const handleDrawerToggle = () => setDrawerOpen(!drawerOpen);
  const accessibleItems = navigationItems.filter((item) =>
    user ? user.role?.permissions?.[item.permissionKey] !== "NULL" : false
  );
  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 md:px-6">
      <div className="flex items-center gap-4 flex-1">
        {/* Hamburger for mobile */}
        {isMobile && (
          <IconButton onClick={handleDrawerToggle}>
            <Menu className="w-6 h-6 text-gray-700" />
          </IconButton>
        )}

        {isMobile && (
          <img src={LOGO} alt="Logo" className="w-8 h-8 object-contain" />
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-8 h-8 rounded-full"
              />
            ) : (
              <User className="w-4 h-4 text-gray-600" />
            )}
          </div>
          <div className="hidden md:block">
            <p className="text-sm font-medium text-gray-900">{user?.name}</p>
            <p className="text-xs text-gray-500 capitalize">
              {user?.role?.replace("-", " ")}
            </p>
          </div>
        </div>

        <Button variant="ghost" size="sm" onClick={onLogout}>
          <LogOut className="w-4 h-4" />
        </Button>
      </div>

      {/* Drawer that slides the Sidebar on mobile */}
      <Drawer
        anchor="left"
        open={drawerOpen}
        onClose={handleDrawerToggle}
        PaperProps={{
          sx: { width: 260, backgroundColor: "#fff" },
        }}
      >
        <Box className="p-4 border-b border-gray-200 mb-4">
          <div className="flex items-center gap-3">
            <img src={LOGO} alt="Logo" className="w-10 h-10" />
            <div>
              <h1 className="text-lg font-semibold text-gray-900">VIS AI</h1>
              <p className="text-xs text-gray-500">Enterprise Security</p>
            </div>
          </div>
        </Box>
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
                onClick={handleDrawerToggle}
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
      </Drawer>
    </header>
  );
}
