// BasicIncidentDetails.jsx
import React, { useEffect, useState } from "react";
import { CustomForm } from "../../core/custom-form";
import { BASIC_INFO_FORM_CONFIG } from "../helpers/incident-helper";
import { convertToCamelCaseFromUnderScore } from "../../utils/statusUtils";

const BasicIncidentDetails = ({ details }) => {
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (details) {
      setFormData({
        currentStage: details.currentStage || "",
        category:
          `${convertToCamelCaseFromUnderScore(details?.category?.name)}` || "",
        location: details?.location || "",
        camera: details?.relatedCamera?.name || "",
        description: details?.description || "",
        immediateAction: details.immediateActionTaken || "",
      });
    }
  }, [details]);

  return (
    <div>
      <CustomForm
        fields={BASIC_INFO_FORM_CONFIG}
        formData={formData}
        setFormData={setFormData}
        errors={{}}
        rowCols={3}
      />
    </div>
  );
};

export default BasicIncidentDetails;
