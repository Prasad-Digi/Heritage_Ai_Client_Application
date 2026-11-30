/** @format */
import React, { useState } from "react";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils"; // helper for classNames
import { Tooltip } from "@mui/material";
import SiAutocomplete from "../si-autocomplete";
import SiDateTimePicker from "../si-timePicker";
import { Combobox } from "../../components/ui/combobox";

// ✅ Upgraded CustomForm with more field types & better UX
export function CustomForm({
  fields,
  formData,
  setFormData,
  errors = {},
  rowCols = 2,
}) {
  const [imagePreview, setImagePreview] = useState({});

  const handleChange = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageChange = (name, file) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview((prev) => ({ ...prev, [name]: reader.result }));
    };
    if (file) reader.readAsDataURL(file);
    handleChange(name, file);
  };

  return (
    <div className="space-y-6">
      <div className={`grid grid-cols-${rowCols} gap-6`}>
        {fields.map((field) => (
          <div
            key={field.name}
            className={cn(
              "space-y-2",
              field.colSpan === 2 ? "col-span-2" : "col-span-1"
            )}
          >
            {field.label && (
              <Label htmlFor={field.name} className="font-medium">
                {field.label}{" "}
                {field?.required && <span className="text-red-500">*</span>}
              </Label>
            )}

            {/* Text / Number / Email / Password */}
            {["text", "number", "email", "password"].includes(field.type) && (
              <Tooltip
                title={
                  field.disabled &&
                  formData[field?.name] &&
                  formData[field.name]
                    ? formData[field.name]
                    : ""
                }
                arrow
                placement="right"
                componentsProps={{
                  tooltip: {
                    style: {
                      whiteSpace: "pre-line",
                      minWidth: formData[field.name]?.length > 256 && 500,
                    },
                  },
                }}
              >
                <span style={{ display: "block" }}>
                  <Input
                    id={field.name}
                    type={field.type}
                    placeholder={field.placeholder}
                    value={formData[field.name] || ""}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                    disabled={field.disabled}
                    min={field.type === "number" ? field.min : undefined}
                    max={field.type === "number" ? field.max : undefined}
                  />
                </span>
              </Tooltip>
            )}

            {/* Time Input */}
            {field.type === "time" && (
              <Input
                id={field.name}
                type="time"
                value={formData[field.name] || ""}
                onChange={(e) => handleChange(field.name, e.target.value)}
                disabled={field.disabled}
                className="w-full"
              />
            )}

            {/* Textarea */}
            {field.type === "textarea" && (
              <Textarea
                id={field.name}
                placeholder={field.placeholder}
                value={formData[field.name] || ""}
                onChange={(e) => handleChange(field.name, e.target.value)}
                disabled={field.disabled}
                rows={field.rows || 3}
              />
            )}

            {/* Autocomplete */}
            {field.type === "autocomplete" && (
              <SiAutocomplete
                options={field.options}
                value={formData[field.name] || ""}
                onChange={(value) => handleChange(field.name, value)}
                placeholder={field.placeholder || field.label}
                disabled={field.disabled}
                multiple={field.multiple}
                onInputChange={field?.onInputChange}
              />
            )}

            {/* Select */}
            {field.type === "select" && (
              <Select
                value={formData[field.name] || ""}
                onValueChange={(val) => handleChange(field.name, val)}
                disabled={field.disabled}
              >
                <SelectTrigger>
                  <SelectValue placeholder={field.placeholder || "Select"} />
                </SelectTrigger>
                <SelectContent>
                  {field.options?.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {/* Creatable Combobox (camera branch) */}
            {field.type === "combobox" && (
              <Combobox
                options={field.options || []}
                value={formData[field.name] || ""}
                onChange={(val) => handleChange(field.name, val)}
                placeholder={field.placeholder || "Type to search or add new..."}
                emptyText={field.emptyText || "No matches — keep typing to add it as new."}
                disabled={field.disabled}
              />
            )}

            {/* Date */}
            {field.type === "date" && (
              <Input
                id={field.name}
                type="date"
                value={formData[field.name] || ""}
                onChange={(e) => handleChange(field.name, e.target.value)}
                disabled={field.disabled}
              />
            )}

            {/* DateTime */}
            {field.type === "datetime" && (
              <Input
                id={field.name}
                type="datetime-local"
                value={formData[field.name] || ""}
                onChange={(e) => handleChange(field.name, e.target.value)}
                disabled={field.disabled}
              />
            )}

            {/* DateTime Picker (Custom) */}
            {field.type === "datetime-picker" && (
              <SiDateTimePicker
                value={formData[field.name] || ""}
                onChange={(value) => handleChange(field.name, value)}
                placeholder={field.placeholder}
                disabled={field.disabled}
              />
            )}

            {/* Checkbox */}
            {field.type === "checkbox" && (
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id={field.name}
                  checked={formData[field.name] || false}
                  onChange={(e) => handleChange(field.name, e.target.checked)}
                  disabled={field.disabled}
                  className="rounded border-gray-300"
                />
                <Label htmlFor={field.name} className="text-sm font-normal">
                  {field.checkboxLabel || field.placeholder}
                </Label>
              </div>
            )}

            {/* Radio Group */}
            {field.type === "radio" && (
              <div className="space-y-2">
                {field.options?.map((opt) => (
                  <div key={opt.value} className="flex items-center space-x-2">
                    <input
                      type="radio"
                      id={`${field.name}-${opt.value}`}
                      name={field.name}
                      value={opt.value}
                      checked={formData[field.name] === opt.value}
                      onChange={(e) => handleChange(field.name, e.target.value)}
                      disabled={field.disabled}
                    />
                    <Label
                      htmlFor={`${field.name}-${opt.value}`}
                      className="text-sm font-normal"
                    >
                      {opt.label}
                    </Label>
                  </div>
                ))}
              </div>
            )}

            {/* File Upload */}
            {field.type === "file" && (
              <Input
                id={field.name}
                type="file"
                accept={field.accept}
                onChange={(e) => handleChange(field.name, e.target.files[0])}
                disabled={field.disabled}
              />
            )}

            {/* Image Upload */}
            {field.type === "image" && (
              <div>
                <Input
                  id={field.name}
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleImageChange(field.name, e.target.files[0])
                  }
                  disabled={field.disabled}
                />
                {imagePreview[field.name] && (
                  <img
                    src={imagePreview[field.name]}
                    alt="preview"
                    className="mt-2 max-h-40 rounded border"
                  />
                )}
              </div>
            )}

            {/* Hidden Field */}
            {field.type === "hidden" && (
              <input
                type="hidden"
                name={field.name}
                value={formData[field.name] || ""}
              />
            )}

            {/* Custom Field */}
            {field.type === "custom" && field.render && (
              <div>{field.render(formData, handleChange)}</div>
            )}

            {/* Error Display */}
            {errors?.[field.name] && (
              <p className="text-red-500 text-sm">{errors[field.name]}</p>
            )}

            {/* Help Text */}
            {field.helpText && (
              <p className="text-gray-500 text-sm">{field.helpText}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
