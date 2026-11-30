import React, { useEffect, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Users,
  Clock,
  AlertTriangle,
  UserCheck,
  Search as SearchIcon,
  CheckCircle,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { CustomForm } from "../../core/custom-form";
import CommonTable from "../ui/custom-table";
import moment from "moment";
import { HTTP_METHODS, invokeApi, plainApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import {
  categoryFields1,
  categoryFields2,
  categoryFields3,
} from "../helpers/category-helper";
import SiAutocomplete from "../../core/si-autocomplete";

const STAGE_CONFIG = {
  stageOne: {
    name: "Assignment & Acknowledgement",
    description: "Initial assignment and incident acknowledgement",
    status: "Open",
    color: "bg-blue-50 border-blue-200 text-blue-800",
    icon: UserCheck,
  },
  stageTwo: {
    name: "Investigation & Diagnosis",
    description: "Investigation and root cause analysis",
    status: "Investigation",
    color: "bg-yellow-50 border-yellow-200 text-yellow-800",
    icon: SearchIcon,
  },
  stageThree: {
    name: "Resolution & Recovery",
    description: "Implementation of resolution and recovery",
    status: "Resolved",
    color: "bg-green-50 border-green-200 text-green-800",
    icon: CheckCircle,
  },
  stageFour: {
    name: "Closure & Review",
    description: "Final closure and post-incident review",
    status: "Closed",
    color: "bg-gray-50 border-gray-200 text-gray-800",
    icon: XCircle,
  },
};
const CategoryModal = ({ isOpen, onClose, onSubmit, category, title }) => {
  const initialFormState = {
    name: "",
    description: "",
    department: "",
    stageOne: "",
    stageTwo: "",
    stageThree: "",
    stageFour: "",
    escalationMatrix: [{ level: 1, timeInMinutes: 30, escalateTo: "" }],
  };

  const [formData, setFormData] = useState(category || initialFormState);
  const [errors, setErrors] = useState({});
  const [departments, setDepartments] = useState([]);
  const [userList, setUserList] = useState([]);
  const [categoryList, setCategoryList] = useState([]);
  let userTimeout = null;
  const loadUserOptions = async (inputValue, type = "name") => {
    try {
      const response = await plainApi(
        HTTP_METHODS.GET,
        `${HOSTNAME}${REST_URLS.SEARCH_USER}`,
        null,
        { searchTerm: inputValue }
      );
      const data = response || [];
      if (type === "name") {
        setUserList(
          data?.results?.map((item) => ({
            label: item.name,
            value: item.id,
          }))
        );
      }
    } catch (error) {
      console.error("Error fetching ticket options:", error);
    }
  };
  const handleUserSearch = (newInputValue, type) => {
    clearTimeout(userTimeout);
    if (newInputValue) {
      userTimeout = setTimeout(() => loadUserOptions(newInputValue, type), 300);
    }
  };
  useEffect(() => {
    if (category) {
      const normalizeUser = (user) =>
        user
          ? {
              label: user.name,
              value: user.id,
            }
          : "";

      const normalizeEscalation = (matrix) =>
        matrix?.map((level) => ({
          ...level,
          escalateTo: level.escalateTo
            ? {
                label: level.escalateTo.name,
                value: level.escalateTo.id,
              }
            : "",
        })) || [];

      setFormData({
        ...category,
        stageOne: normalizeUser(category.stageOne),
        stageTwo: normalizeUser(category.stageTwo),
        stageThree: normalizeUser(category.stageThree),
        stageFour: normalizeUser(category.stageFour),
        escalationMatrix: normalizeEscalation(category.escalationMatrix),
        isSubcategory: category?.parent ? true : false,
        parent: category?.parent ? category.parent : null,
      });
    } else {
      setFormData(initialFormState);
    }
    setErrors({});
  }, [category, isOpen, categoryList]);

  const loadAllCategories = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.CATEGORY}`, null, {
      limit: 100,
      page: 1,
    })
      .then((res) => {
        if (!res?.message) {
          const result = res?.results
            ?.map(
              (ele) =>
                !ele?.parent && {
                  label: ele.name,
                  value: ele.id,
                }
            )
            .filter((ele) => ele && ele);
          setCategoryList(result);
        }
      })
      .catch((err) => console.error(err));
  };
  const addEscalationLevel = () => {
    setFormData((prev) => ({
      ...prev,
      escalationMatrix: [
        ...prev.escalationMatrix,
        {
          level: prev.escalationMatrix.length + 1,
          timeInMinutes: 30,
          escalateTo: "",
        },
      ],
    }));
  };

  const removeEscalationLevel = (index) => {
    setFormData((prev) => ({
      ...prev,
      escalationMatrix: prev.escalationMatrix.filter((_, i) => i !== index),
    }));
  };

  const updateEscalationLevel = (index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      escalationMatrix: prev.escalationMatrix.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name?.trim()) newErrors.name = "Category name is required";
    if (!formData.department) newErrors.department = "Department is required";
    if (!formData.stageOne) newErrors.stageOne = "Stage 1 assignee is required";
    if (!formData.stageTwo) newErrors.stageTwo = "Stage 2 assignee is required";
    if (!formData.stageThree)
      newErrors.stageThree = "Stage 3 assignee is required";
    if (!formData.stageFour)
      newErrors.stageFour = "Stage 4 assignee is required";
    if (formData?.isSubcategory && !formData?.parent) {
      newErrors.parent = "Parent is required for subcategory";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  const loadDepartments = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.DEPARTMENT}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res.message) {
          setDepartments(res?.results || []);
        }
      })
      .catch((err) => console.error(err));
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const formattedData = {
      name: formData?.name,
      description: formData?.description,
      department: formData?.department,
      stageOne: formData.stageOne?.value || "",
      stageTwo: formData.stageTwo?.value || "",
      stageThree: formData.stageThree?.value || "",
      stageFour: formData.stageFour?.value || "",
      escalationMatrix: formData.escalationMatrix?.map((level) => ({
        ...level,
        escalateTo: level.escalateTo?.value || "",
      })),
    };
    if (formData.isSubcategory) {
      formattedData["parent"] = formData?.parent;
    } else {
      formattedData["parent"] = null;
    }
    onSubmit(formattedData, formData?.id);
  };

  useEffect(() => {
    loadDepartments();
    loadAllCategories();
  }, []);
  console.log(formData);
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {category
              ? "Update the incident category details"
              : "Create a new incident category with escalation matrix"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <CustomForm
            fields={categoryFields1(departments)}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
          />
          <CustomForm
            fields={categoryFields2}
            formData={formData}
            setFormData={setFormData}
            errors={errors}
            rowCols={1}
          />
          {formData?.isSubcategory && (
            <CustomForm
              fields={categoryFields3(categoryList)}
              formData={formData}
              setFormData={setFormData}
              errors={errors}
              rowCols={1}
            />
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <Users className="h-5 w-5 text-blue-600" />
              <h3 className="font-semibold text-lg">Stage Assignees</h3>
              <span className="text-sm text-gray-500">
                Configure assignees for each incident stage
              </span>
            </div>

            <div className="grid grid-cols-1 ">
              {Object.entries(STAGE_CONFIG).map(([stageKey, config]) => {
                const StageIcon = config.icon;
                return (
                  <Card key={stageKey} className="mb-2">
                    <CardHeader className="">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-full ${config.color}`}>
                          <StageIcon className="h-4 w-4" />
                        </div>
                        <div className="flex-1">
                          <CardTitle className="text-sm font-medium">
                            {config.name}
                          </CardTitle>
                          <CardDescription className="text-xs mt-1">
                            {config.description}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="space-y-2">
                        <SiAutocomplete
                          value={formData[stageKey]}
                          onChange={(val) =>
                            setFormData((prev) => ({
                              ...prev,
                              [stageKey]: val,
                            }))
                          }
                          options={userList}
                          placeholder="Search User Name"
                          onInputChange={(newInputValue) =>
                            handleUserSearch(newInputValue, "name")
                          }
                          disablePortal
                        />

                        {errors[stageKey] && (
                          <p className="text-xs text-red-600">
                            {errors[stageKey]}
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Escalation Matrix Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="font-medium text-sm">Escalation Matrix</label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEscalationLevel}
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Add Level
              </Button>
            </div>

            <div className="space-y-3">
              {formData.escalationMatrix?.map((level, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Level {level.level}</Badge>
                  </div>

                  <div className="flex-1 flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-gray-500" />
                      <Input
                        type="number"
                        placeholder="Minutes"
                        value={level.timeInMinutes}
                        onChange={(e) =>
                          updateEscalationLevel(
                            index,
                            "timeInMinutes",
                            parseInt(e.target.value) || 0
                          )
                        }
                        className="w-20"
                      />
                      <span className="text-sm text-gray-500">mins</span>
                    </div>

                    <div className="flex-1">
                      <SiAutocomplete
                        value={level.escalateTo}
                        onChange={(val) =>
                          updateEscalationLevel(index, "escalateTo", val)
                        }
                        options={userList}
                        placeholder="Search  escalation user"
                        onInputChange={(newInputValue) =>
                          handleUserSearch(newInputValue, "name")
                        }
                        disablePortal
                      />
                    </div>
                  </div>

                  {formData.escalationMatrix.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeEscalationLevel(index)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit}>
              {category ? "Update Category" : "Create Category"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CategoryModal;
