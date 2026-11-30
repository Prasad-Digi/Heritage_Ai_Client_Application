import React, { useContext, useEffect, useState } from "react";

import { Button } from "./ui/button";
import CameraSet from "./helper-components/CameraSet";
import {
  Settings,
  Users,
  Shield,
  Search,
  Edit,
  Trash2,
  Eye,
  UserPlus,
  Key,
  FileText,
  Building2,
} from "lucide-react";
import {
  APP_SECTIONS,
  formatPermission,
  getRoleColor,
  getRoleLabel,
  USER_PERMISSIONS,
  hasPermission,
} from "../utils/statusUtils";
import { AddUserModal } from "./modals/AddUserModal";
import { EditUserModal } from "./modals/EditUserModal";
import { toast } from "./ui/toast";
import { HTTP_METHODS, invokeApi } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { AddRoleModal } from "./modals/AddRoleModal";
import moment from "moment/moment";
import { UserContext } from "../context";
import CommonTable from "./ui/custom-table";
// import { UsersTab } from "./tabs/UsersTab";
import { RolesTab } from "./helper-components/RolesTab";
import { SettingsTab } from "./helper-components/SettingsTab";
import { UsersTab } from "./helper-components/UsersTab";
import { AuditTab } from "./helper-components/AuditTab";
import { OrganizationsTab } from "./helper-components/OrganizationTab";
import Department from "./helper-components/Department";
import { ShiftMaster } from "./helper-components/ShiftMaster";
import Category from "./helper-components/Category";
import BranchMaster from "./helper-components/BranchMaster";

export function AdminPanel() {
  const [activeTab, setActiveTab] = useState("users");
  const { user } = useContext(UserContext);
  const auditLogs = [
    {
      id: "1",
      userId: "2",
      userName: "Sarah Security",
      action: "Login",
      resource: "System",
      timestamp: "2024-01-15 15:45:23",
      ipAddress: "192.168.1.100",
      status: "success",
    },
    {
      id: "2",
      userId: "1",
      userName: "John Administrator",
      action: "User Created",
      resource: "User Management",
      timestamp: "2024-01-15 14:30:12",
      ipAddress: "192.168.1.50",
      status: "success",
    },
    {
      id: "3",
      userId: "3",
      userName: "Mike HR",
      action: "Report Generated",
      resource: "Attendance Report",
      timestamp: "2024-01-15 09:15:45",
      ipAddress: "192.168.1.75",
      status: "success",
    },
  ];
  // Define all possible tabs with their required section keys
  const allTabs = [
    {
      id: "users",
      label: "Users",
      icon: Users,
      section: APP_SECTIONS.SETTINGS,
    },
    {
      id: "roles",
      label: "Roles",
      icon: Shield,
      section: APP_SECTIONS.SETTINGS,
    },
    // {
    //   id: "org",
    //   label: "Organisation",
    //   icon: Shield,
    //   section: APP_SECTIONS.SETTINGS,
    // },
    {
      id: "branch",
      label: "Branch",
      icon: Building2,
      section: APP_SECTIONS.SETTINGS,
    },
    {
      id: "department",
      label: "Department",
      icon: Shield,
      section: APP_SECTIONS.SETTINGS,
    },
    {
      id: "category",
      label: "Incident Category Master",
      icon: Shield,
      section: APP_SECTIONS.SETTINGS,
    },
    // {
    //   id: "audit",
    //   label: "Audit Log",
    //   icon: FileText,
    //   section: APP_SECTIONS.SETTINGS,
    // },
    // {
    //   id: "settings",
    //   label: "Settings",
    //   icon: Settings,
    //   section: APP_SECTIONS.SETTINGS,
    // },
    {
      id: "shiftMaster",
      label: "Shift Master",
      icon: Settings,
      section: APP_SECTIONS.SETTINGS,
    },
    {
      id: "cameraSet",
      label: "Camera Set Master",
      icon: Settings,
      section: APP_SECTIONS.SETTINGS,
    },
  ];

  // Filter tabs based on user permissions
  const permittedTabs = allTabs.filter((tab) =>
    hasPermission(user, tab.section)
  );

  // If no permitted tabs, show access restricted
  if (permittedTabs.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Shield className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h2 className="text-xl text-gray-900 mb-2">Access Restricted</h2>
          <p className="text-gray-600">
            You don't have permission to access the administration panel.
          </p>
        </div>
      </div>
    );
  }

  // Ensure activeTab is always a permitted tab
  useEffect(() => {
    if (!permittedTabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(permittedTabs[0].id);
    }
  }, [permittedTabs]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl text-gray-900 mb-2">Administration Panel</h1>
          <p className="text-gray-600">
            Manage users, permissions, and system configuration
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="w-full overflow-x-auto">
        <div className="inline-flex gap-2 p-1 bg-gray-100 rounded-lg min-w-max sm:min-w-0">
          {permittedTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Button
                key={tab.id}
                variant={activeTab === tab.id ? "default" : "ghost"}
                size="sm"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-2 whitespace-nowrap"
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Content based on active tab */}
      {activeTab === "users" && <UsersTab user={user} />}
      {activeTab === "roles" && <RolesTab user={user} />}
      {activeTab === "org" && <OrganizationsTab user={user} />}
      {activeTab === "branch" && <BranchMaster user={user} />}
      {activeTab === "department" && <Department user={user} />}
      {activeTab === "audit" && <AuditTab auditLogs={auditLogs} />}
      {activeTab === "settings" && <SettingsTab />}
      {activeTab === "cameraSet" && <CameraSet user={user} />}
      {activeTab === "shiftMaster" && <ShiftMaster user={user} />}
      {activeTab === "category" && <Category user={user} />}
    </div>
  );
}
