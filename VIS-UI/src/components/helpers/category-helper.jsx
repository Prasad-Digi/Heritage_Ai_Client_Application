import { Button } from "../ui/button";

import { Badge } from "../ui/badge";
import { Edit, Trash2, AlertTriangle } from "lucide-react";
import { APP_SECTIONS, hasPermission } from "../../utils/statusUtils";
import moment from "moment";
export const categoryColumns = (userData) => [
  {
    key: "category",
    header: "Category",
    render: (category) => (
      <div className="space-y-1">
        <p className="font-medium text-sm">{category.name}</p>
        <p
          className="text-xs text-gray-500 line-clamp-2"
          title={category.description}
        >
          {category.description}
        </p>
      </div>
    ),
  },

  {
    key: "stages",
    header: "Stage Assignees",
    render: (category) => (
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-xs">
          <div className="flex items-center gap-1 text-xs">
            <Badge variant="secondary" className="text-xs px-1">
              1
            </Badge>
            <span className="text-gray-600">{category.stageOne?.name}</span>
          </div>
          <div className="flex items-center gap-1 text-xs">
            <Badge variant="secondary" className="text-xs px-1">
              2
            </Badge>
            <span className="text-gray-600">{category.stageTwo?.name}</span>
          </div>
        </div>
        <div className="text-xs text-gray-400">+2 more stages</div>
      </div>
    ),
  },
  {
    key: "escalation",
    header: "Escalation",
    render: (category) => (
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-orange-500" />
        <span className="text-sm">
          {category.escalationMatrix?.length || 0} levels
        </span>
      </div>
    ),
  },
  {
    key: "created",
    header: "Created",
    render: (category) => (
      <div className="text-sm text-gray-600">
        {moment(category.createdAt).format("DD/MM/YYYY")}
      </div>
    ),
  },

  {
    key: "actions",
    header: "Actions",
    render: (category, onClick) => (
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onClick(category, "EDIT")}
          className="hover:bg-blue-50 hover:text-blue-600"
          disabled={
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "ADMIN") &&
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "WRITE")
          }
        >
          <Edit className="h-3 w-3" />
        </Button>
        {/* <Button
          size="sm"
          variant="ghost"
          className="text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={() => onClick(category, "DELETE")}
          disabled={
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "ADMIN") &&
            !hasPermission(userData, APP_SECTIONS.SETTINGS, "WRITE")
          }
        >
          <Trash2 className="h-3 w-3" />
        </Button> */}
      </div>
    ),
  },
];

export const categoryFields1 = (departments) => [
  {
    name: "name",
    label: "Category Name",
    type: "text",
    required: true,
    placeholder: "Network Issues",
    colSpan: 1,
    disabled: true,
  },
  {
    name: "department",
    label: "Department",
    type: "select",
    required: true,
    placeholder: "Select department",
    options: departments.map((dept) => ({
      value: dept.id,
      label: dept.name,
    })),
    colSpan: 1,
  },
];
export const categoryFields2 = [
  {
    name: "description",
    label: "Description",
    type: "textarea",
    placeholder: "Brief description of this category...",
    colSpan: 1,
  },
  {
    name: "isSubcategory",
    placeholder: "Is Subcategory?",
    type: "checkbox",
    colSpan: 1,
  },
];
export const categoryFields3 = (categories) => [
  {
    name: "parent",
    label: "Parent Category",
    type: "select",
    required: true,
    placeholder: "Select Parent Category",
    options: categories,
    colSpan: 1,
  },
];
