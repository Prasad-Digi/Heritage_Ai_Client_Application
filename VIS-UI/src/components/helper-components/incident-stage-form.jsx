import React, { useState, useEffect, useContext } from "react";
import { CustomForm } from "../../core/custom-form";
import { HTTP_METHODS, invokeApi, plainApi } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { Button } from "../ui/button";
import SiFileUpload from "../../core/file-uploader/index";
import { Label } from "../ui/label";
import { getFileNameFromUrl, splitFileName } from "../../utils/statusUtils";
import { UserContext } from "../../context";
import { Typography } from "@mui/material";

const getStageForm = ({ stage, usersList, handleUserSearch }) => {
  const stageFieldConfigs = {
    "Assignment and Acknowledgement": [
      {
        name: "assignedTo",
        label: "Assigned To",
        type: "autocomplete",
        options: usersList,
        disabled: true,
      },
      {
        name: "acknowledgedBy",
        label: "Acknowledged By",
        type: "autocomplete",
        required: true,
        options: usersList,
        onInputChange: (newInputValue) =>
          handleUserSearch(newInputValue, "name"),
      },
      { name: "comments", label: "Comments", type: "textarea" },
    ],

    "Investigation and Diagnosis": [
      {
        name: "investigatedBy",
        label: "Investigated By",
        type: "autocomplete",
        disabled: true,
        options: usersList,
      },

      {
        name: "investigatedAt",
        label: "Investigated At",
        type: "date",
        required: true,
      },
      {
        name: "rootCause",
        label: "Root Cause",
        type: "textarea",
        required: true,
      },
      {
        name: "diagnosisNotes",
        label: "Diagnosis Notes",
        type: "textarea",
        required: true,
      },
    ],

    "Resolution and Recovery": [
      {
        name: "resolvedBy",
        label: "Resolved By",
        type: "autocomplete",
        disabled: true,
        options: usersList,
      },
      {
        name: "resolutionTimestamp",
        label: "Resolution Time",
        type: "datetime",
        required: true,
      },
      {
        name: "resolutionType",
        label: "Resolution Type",
        type: "select",
        required: true,
        options: [
          { value: "Permanent Fix", label: "Permanent Fix" },
          { value: "Temporary Fix", label: "Temporary Fix" },
        ],
      },
      {
        name: "verificationStatus",
        label: "Verification Status",
        type: "select",
        required: true,
        options: [
          { value: "Success", label: "Success" },
          { value: "Failure", label: "Failure" },
        ],
      },
      {
        name: "resolutionSummary",
        label: "Resolution Summary",
        type: "textarea",
        required: true,
      },
      {
        name: "verificationNotes",
        label: "Verification Notes",
        type: "textarea",
      },
    ],

    "Closure and Review": [
      {
        name: "closedBy",
        label: "Closed By",
        type: "autocomplete",
        disabled: true,
        options: usersList,
      },
      {
        name: "closureTimestamp",
        label: "Closure Time",
        type: "datetime",
        required: true,
      },
      {
        name: "approvedByHOD",
        label: "Approved By HOD",
        type: "select",
        options: [
          { value: true, label: "Yes" },
          { value: false, label: "No" },
        ],
      },
      {
        name: "approvalTimestamp",
        label: "Approval Time",
        type: "datetime",
        required: true,
      },
      {
        name: "closureComments",
        label: "Closure Comments",
        type: "textarea",
        required: true,
      },
      { name: "lessonsLearned", label: "Lessons Learned", type: "textarea" },
      {
        name: "preventiveActions",
        label: "Preventive Actions",
        type: "textarea",
      },
    ],
  };

  return stageFieldConfigs[stage] || [];
};

const IncidentStageForm = ({ details, onSubmit }) => {
  const [formData, setFormData] = useState({});
  const [usersList, setUsersList] = useState([]);
  const [errors, setErrors] = useState({});
  const currentStage = details?.currentStage;
  const { user } = useContext(UserContext);
  const stageKeyMap = {
    "Assignment and Acknowledgement": "stage1",
    "Investigation and Diagnosis": "stage2",
    "Resolution and Recovery": "stage3",
    "Closure and Review": "stage4",
  };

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
        setUsersList(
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
  const loadUsers = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.USERS}`, null, {
      limit: 100,
    })
      .then((res) => {
        if (!res.message) {
          const usersOptions = res.results.map((user) => ({
            value: user.id,
            label: user.name,
          }));
          setUsersList(usersOptions);
        }
      })
      .catch((err) => console.error(err));
  };
  useEffect(() => {
    if (currentStage) {
      const stageKey = stageKeyMap[currentStage];
      let defaultValue = {};

      switch (stageKey) {
        case "stage1":
          defaultValue = {
            assignedTo: {
              label: details[stageKey]?.assignedTo?.userName,
              value: details[stageKey]?.assignedTo?.userId,
            },
          };
          break;
        case "stage2":
          defaultValue = {
            investigatedBy: {
              label: details[stageKey]?.investigatedBy?.userName,
              value: details[stageKey]?.investigatedBy?.userId,
            },
          };
          break;
        case "stage3":
          defaultValue = {
            resolvedBy: {
              label: details[stageKey]?.resolvedBy?.userName,
              value: details[stageKey]?.resolvedBy?.userId,
            },
          };
          break;
        case "stage4":
          defaultValue = {
            closedBy: {
              label: details[stageKey]?.closedBy?.userName,
              value: details[stageKey]?.closedBy?.userId,
            },
          };
          break;
        default:
          break;
      }

      if (stageKey && details[stageKey]) {
        setFormData({
          ...details[stageKey],
          ...defaultValue,
          // assignedTo: {
          //   label: details[stageKey]?.userName || "Zeenat Admin",
          //   value: details[stageKey]?.userId,
          // },
        });
      } else {
        setFormData({});
      }
    }
    // loadUsers();
  }, [details, currentStage]);

  if (!currentStage) return <p>No active stage found.</p>;

  const stageKey = stageKeyMap[currentStage];
  const stageData = details[stageKey] || {};
  const assignedUser =
    stageData?.assignedTo ||
    stageData?.investigatedBy ||
    stageData?.resolvedBy ||
    stageData?.closedBy;

  const isCurrentUserAssigned = assignedUser?.userId === user?.id;

  if (!isCurrentUserAssigned) {
    return (
      <>
        <p className="text-gray-500 italic">
          You are not assigned to this stage. Only the assigned user can update.
        </p>
        <Typography>Assigned To: {details?.pendingWithUserName}</Typography>
      </>
    );
  }

  const normalizeUserFields = (data) => {
    const normalized = { ...data };
    Object.keys(normalized).forEach((key) => {
      const val = normalized[key];
      if (val && typeof val === "object" && "value" in val && "label" in val) {
        normalized[key] = {
          userId: val.value,
          userName: val.label,
        };
      }
    });
    return normalized;
  };

  const fields = getStageForm({
    stage: currentStage,
    usersList,
    handleUserSearch,
  });
  const validateForm = () => {
    const newErrors = {};
    fields.forEach((field) => {
      if (field.required && !formData[field.name]) {
        newErrors[field.name] = `${field.label || field.name} is required`;
      }
    });
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  const handleSave = () => {
    if (!validateForm()) return;

    const stageDataKeyMap = {
      "Assignment and Acknowledgement": "stage1",
      "Investigation and Diagnosis": "stage2",
      "Resolution and Recovery": "stage3",
      "Closure and Review": "stage4",
    };

    const stageDataKey = stageDataKeyMap[currentStage];
    const normalizedData = normalizeUserFields(formData);

    const payload = {
      stage: stageDataKey,
      updateData: normalizedData,
    };
    onSubmit(payload);
    setFormData({});
  };
  return (
    <div>
      <CustomForm
        fields={fields}
        formData={formData}
        setFormData={setFormData}
        errors={errors}
        rowCols={2}
      />

      {currentStage === "Investigation and Diagnosis" && (
        <div>
          <Label className="font-medium mt-6 mb-2">Upload Evidences</Label>
          <SiFileUpload
            callBack={(newFile) =>
              setFormData((prevVal) => ({
                ...prevVal,
                evidence: [...(prevVal?.evidence || []), newFile?.cleanUrl],
              }))
            }
            url={`${HOSTNAME}${REST_URLS.UPLOAD_FILES}`}
            title="Upload Evidence"
          />
          {formData?.evidence?.length > 0 &&
            formData.evidence.map((file) => (
              <a
                key={file}
                href={splitFileName(file)}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-blue-600 underline mt-2"
              >
                {getFileNameFromUrl(file, 100)}
              </a>
            ))}
        </div>
      )}

      <div className="flex justify-center mt-6">
        <Button onClick={handleSave} style={{ width: "20%" }}>
          Save
        </Button>
      </div>
    </div>
  );
};

export default IncidentStageForm;
