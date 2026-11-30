/** @format */

import React, { useState } from "react";
import "./index.scss";
import { IconButton } from "@mui/material";
import { invokeUploadFile } from "../../utils/http-service";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { Upload, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "../../components/ui/toast";

const SiFileUpload = ({ title, clsName, url, callBack, id, fileTypes }) => {
  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("");

  const onFormSubmit = (e) => {
    e.preventDefault();
    fileUpload();
  };

  const onChange = (e) => {
    setFile(e.target.files[0]);
  };

  const fileUpload = () => {
    const formData = new FormData();
    formData.append("upload", file);
    setUploadStatus("Uploading...");
    const apiUrl = url ? url : `${HOSTNAME}${REST_URLS.UPLOAD_FILES}/${id}`;
    return invokeUploadFile(apiUrl, formData)
      .then((response) => {
        if (response.status === 200) {
          toast.success("Uploaded Successfully");
          setFile(null);
          setUploadStatus("");
          const url = response.data.url?.split("?")[0];
          callBack && callBack({ ...response.data, url: url });
        } else {
          toast.error(
            (response.data && response.data.message) || "Upload Failed"
          );
          setUploadStatus("");
          setFile(null);
        }
      })
      .catch(() => {
        toast.error("Upload Failed");
        setUploadStatus("");
        setFile(null);
      });
  };

  return (
    <form className={`spidle-upload-file ${clsName}`}>
      {file === null ? (
        <IconButton
          title="Attach file"
          size="small"
          style={{
            background: "#001A53",
            color: "#fff",
            borderRadius: "6px",
            minWidth: "150px",
            fontSize: "13px",
            cursor: "pointer",
            padding: 7,
            width: "100%",
          }}
        >
          <label
            htmlFor={title ? "file-upload-with-type" : "file-upload"}
            className="MuiButtonBase-root MuiButton-root MuiButton-contained MuiButton-containedPrimary upload-button"
          >
            <Upload width={12} height={12} />
            {title ? title : " Upload Documents"}
          </label>
        </IconButton>
      ) : (
        <label title={(file && file.name) || ""} className="uploaded-file-name">
          {(file && file.name) || ""}
        </label>
      )}
      <input
        id={title ? "file-upload-with-type" : "file-upload"}
        type="file"
        accept={
          fileTypes
            ? Array.isArray(fileTypes)
              ? fileTypes.join(",")
              : fileTypes
            : "*"
        }
        onChange={(event) => {
          onChange(event);
          event.target.value = null;
        }}
      />
      {file !== null && (
        <span>
          <IconButton
            color="primary"
            onClick={onFormSubmit}
            title="Upload"
            disabled={uploadStatus}
          >
            <CheckCircle2
              width="1.5rem"
              height="1.5rem"
              style={{ color: "#529e29" }}
            />
          </IconButton>
          <IconButton
            color="primary"
            onClick={() => setFile(null)}
            title="Clear"
            disabled={uploadStatus}
          >
            <XCircle
              width="1.5rem"
              height="1.5rem"
              style={{ color: "#c83232" }}
            />
          </IconButton>
        </span>
      )}
      {uploadStatus}
    </form>
  );
};

export default SiFileUpload;
