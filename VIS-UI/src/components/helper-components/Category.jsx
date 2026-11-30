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

import { Search, Plus, AlertTriangle } from "lucide-react";

import CommonTable from "../ui/custom-table";
import CategoryModal from "../modals/AddCategoryModal";
import { categoryColumns } from "../helpers/category-helper";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { toast } from "../ui/toast";
import {
  APP_SECTIONS,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
const Category = ({ user }) => {
  const [categories, setCategories] = useState({});
  const [filters, setFilters] = useState({
    page: 1,
    limit: 10,
    search: "",
    sortBy: "-createdAt",
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editCategory, setEditCategory] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleFilterChange = (key, value) => {
    const updatedFilters = {
      ...filters,
      [key]: value,
      page: key === "search" ? 1 : filters.page,
    };
    setFilters(updatedFilters);
  };
  useEffect(() => {
    if (filters.search === "") {
      loadCategoryList({ ...filters });
      return;
    }
    const handler = setTimeout(() => {
      if (filters?.search !== "") {
        loadCategoryList({ ...filters });
      }
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [filters.search]);
  const loadCategoryList = (filters) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([, value]) => value !== "" && value !== null
      )
    );
    setIsLoading(true);

    invokeApi(
      HTTP_METHODS.GET,
      `${HOSTNAME}${REST_URLS.CATEGORY}`,
      null,
      params
    )
      .then((res) => {
        if (!res.message) {
          setCategories(res);
        }
        setIsLoading(false);
      })
      .catch((err) => console.error(err));
  };
  const handleAddCategory = (categoryData, id = null) => {
    if (id) {
      invokeApi(
        HTTP_METHODS.PUT,
        `${HOSTNAME}${REST_URLS.CATEGORY}/${id}`,
        categoryData
      )
        .then((res) => {
          if (res?.message) {
            toast.error(res.message);
          } else {
            toast.success("Category updated successfully");
            setShowEditModal(false);
            setEditCategory(null);
            loadCategoryList({ ...filters, page: 1 });
          }
        })
        .catch((err) => console.error(err));
    } else {
      invokeApi(
        HTTP_METHODS.POST,
        `${HOSTNAME}${REST_URLS.CATEGORY}`,
        categoryData
      )
        .then((res) => {
          if (res?.message) {
            toast.error(res.message);
          } else {
            toast.success("Category created successfully");
            setShowAddModal(false);
            setEditCategory(null);
            loadCategoryList({ ...filters, page: 1 });
          }
        })
        .catch((err) => console.error(err));
    }
  };

  const handleDeleteCategory = (categoryId) => {
    invokeApi(
      HTTP_METHODS.DELETE,
      `${HOSTNAME}${REST_URLS.CATEGORY}/${categoryId}`
    )
      .then((res) => {
        if (res?.message) {
          toast.error(res.message);
        } else {
          toast.success("Deleted Successfully");

          loadCategoryList({ ...filters, page: 1 });
        }
      })
      .catch((err) => console.error(err));
  };

  const clickHandler = (category, type) => {
    if (type === "DELETE") {
      if (window.confirm("Are you sure you want to delete this category?")) {
        handleDeleteCategory(category.id);
      }
    }
    if (type === "EDIT") {
      setEditCategory(category);
      setShowEditModal(true);
    }
  };
  useEffect(() => {
    loadCategoryList(filters);
  }, []);
  return (
    <div className="space-y-6">
      {/* <div className="flex w-full justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Incident Categories</h2>
          <p className="text-gray-600 mt-1">
            Manage incident categories and escalation workflows
          </p>
        </div>
        {(hasPermission(user, APP_SECTIONS.SETTINGS, USER_PERMISSIONS.WRITE) ||
          hasPermission(
            user,
            APP_SECTIONS.SETTINGS,
            USER_PERMISSIONS.ADMIN
          )) && (
          <Button onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4" />
            Add Category
          </Button>
        )}
      </div> */}

      {/* Main Card */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                Category Management
              </CardTitle>
              <CardDescription>
                Configure incident categories with multi-stage assignments and
                escalation rules
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search categories..."
                  value={filters.search}
                  onChange={(e) => handleFilterChange("search", e.target.value)}
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <CommonTable
            columns={categoryColumns(user)}
            data={categories?.results || []}
            pageCount={categories?.totalPages || 1}
            onChange={(page) => {
              handleFilterChange("page", page);
              loadCategoryList({ ...filters, page: page });
            }}
            onClick={clickHandler}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>

      {/* Add Category Modal */}
      <CategoryModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleAddCategory}
        title="Add New Category"
      />

      {/* Edit Category Modal */}
      <CategoryModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditCategory(null);
        }}
        onSubmit={handleAddCategory}
        category={editCategory}
        title="Edit Category"
      />
    </div>
  );
};

export default Category;
