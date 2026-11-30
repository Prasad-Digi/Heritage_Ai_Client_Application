import {
  APP_SECTIONS,
  formatPermission,
  getRoleColor,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Edit, Trash2 } from "lucide-react";
import moment from "moment";

export const userColumns = (userData) => [
  {
    key: "user",
    header: "User",
    render: (user) => (
      <div>
        <p className="text-sm">{user.name}</p>
        <p className="text-xs text-gray-500">{user.email}</p>
      </div>
    ),
  },
  {
    key: "role",
    header: "Role",
    render: (user) => (
      <Badge className={getRoleColor(user.roleId?.name)}>
        {user?.roleId?.name}
      </Badge>
    ),
  },
  {
    key: "code",
    header: "Employee Code",
    render: (user) => user?.code,
  },
  {
    key: "branch",
    header: "Branch",
    render: (user) => user?.branch || "-",
  },
  {
    key: "lastLogin",
    header: "Last Login",
    render: (user) =>
      user?.lastLogin && moment(user.lastLogin).format("DD/MM/YYYY hh:mma"),
  },
  {
    key: "permissions",
    header: "Permissions",
    render: (user) => {
      const perms = Object.entries(user?.roleId?.permissions || {})
        .filter(([_, value]) => value && value !== "NULL")
        .map(([key]) => key);
      return (
        <div className="flex flex-wrap gap-1">
          {perms.slice(0, 2).map((permission) => (
            <Badge key={permission} variant="outline" className="text-xs">
              {formatPermission(permission)}
            </Badge>
          ))}
          {perms.length > 2 && (
            <Badge variant="outline" className="text-xs">
              +{perms.length - 2}
            </Badge>
          )}
        </div>
      );
    },
  },
  {
    key: "actions",
    header: "Actions",
    render: (user, onClick) => (
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            onClick(user, "EDIT");
          }}
          disabled={
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "ADMIN") &&
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "WRITE")
          }
        >
          <Edit className="h-3 w-3" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-red-600"
          onClick={() => {
            onClick(user, "DELETE");
          }}
          disabled={
            !hasPermission(
              userData,
              APP_SECTIONS.SETTINGS,
              USER_PERMISSIONS.ADMIN
            ) &&
            !hasPermission(
              userData,
              APP_SECTIONS.SETTINGS,
              USER_PERMISSIONS.ADMIN
            )
          }
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    ),
  },
];
export const userFields = (
  roles,
  loadingRoles,
  orgList,
  departments,
  branchOptions = [],
  legacyBranch = ""
) => [
  {
    name: "name",
    label: "Full Name",
    type: "text",
    required: true,
    placeholder: "John Doe",
    colSpan: 1,
  },
  {
    name: "email",
    label: "Email Address",
    type: "text",
    required: true,
    placeholder: "john.doe@company.com",
    colSpan: 1,
  },
  {
    name: "role",
    label: "Role",
    type: "select",
    required: true,
    placeholder: "Select role",
    options: loadingRoles
      ? [{ value: "loading", label: "Loading roles...", disabled: true }]
      : roles.map((r) => ({
          value: r.id,
          label: r.name,
        })),
    colSpan: 1,
  },
  {
    name: "department",
    label: "Department",
    type: "select",
    placeholder: "Select department",
    options: departments,
    colSpan: 1,
    required: true,
  },
  // {
  //   name: "orgId",
  //   label: "Organisation",
  //   type: "select",
  //   placeholder: "Select Org",
  //   options: orgList,
  //   colSpan: 1,
  //   required: true,
  // },
  {
    name: "code",
    label: "Employee Code",
    type: "text",
    placeholder: "Enter Employee code",
    colSpan: 1,
    required: true,
  },
  {
    name: "branch",
    label: "Branch",
    type: "select",
    placeholder: branchOptions.length ? "Select branch" : "No branches available",
    options: branchOptions,
    colSpan: 1,
    disabled: !branchOptions.length,
    helpText: legacyBranch
      ? `Current branch "${legacyBranch}" is not registered. Select one from the list.`
      : !branchOptions.length
      ? "Create a branch under Administration > Branch first"
      : undefined,
  },
  {
    name: "phoneNumber",
    label: "Phone Number",
    type: "text",
    placeholder: "+1 (555) 123-4567",
    colSpan: 1,
  },
  {
    name: "temporaryPassword",
    label: "Temporary Password",
    type: "password",
    placeholder: "Auto-generated or custom",
    colSpan: 1,
  },
  {
    name: "notes",
    label: "Notes",
    type: "text",
    placeholder: "Additional notes about this user...",
    colSpan: 2,
  },
];
