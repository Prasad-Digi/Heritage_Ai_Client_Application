import React, { useEffect, useState } from "react";
import "./index.scss";
import { Typography, Box, IconButton, CircularProgress } from "@mui/material";
import ImageIcon from "@mui/icons-material/Image";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import ArticleIcon from "@mui/icons-material/Article";
import DescriptionIcon from "@mui/icons-material/Description";
import { FileSpreadsheet } from "lucide-react";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import HighlightOffIcon from "@mui/icons-material/HighlightOff";
import { FileUploader } from "react-drag-drop-files";
import moment from "moment";
import { toast } from "../ui/toast";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { invokeUploadFile } from "../../utils/http-service";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";

import {
  getFileExtensionFromUrl,
  getFileNameFromUrl,
  splitFileName,
} from "../../utils/statusUtils";

const fileTypes = [
  "JPG",
  "PNG",
  "GIF",
  "JPEG",
  "PDF",
  "DOC",
  "DOCX",
  "TXT",
  "XLSX",
  "MP4",
];

const TicketFiles = ({ details, loadData, addAttachmentInIncident }) => {
  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [allAttachments, setAllAttachments] = useState([]);
  const [isDownloadingVideo, setIsDownloadingVideo] = useState(false);

  useEffect(() => {
    let collected = [];

    // Evidence videos
    if (details?.evidenceVideos?.length) {
      collected = [
        ...collected,
        ...details.evidenceVideos.map((url) => ({
          url,
          fileName: getFileNameFromUrl(url),
          fileType: getFileExtensionFromUrl(url),
          // isVideo: true,
        })),
      ];
    }

    // Attachments from response data
    if (details?.attachments?.length) {
      collected = [
        ...collected,
        ...details.attachments.map((att) => ({
          url: att.attachmentUrl,
          fileName: getFileNameFromUrl(att.attachmentUrl),
          fileType: getFileExtensionFromUrl(att.attachmentUrl),
          isVideo: false,
        })),
      ];
    }

    setAllAttachments(collected);
  }, [details]);

  const getIconByFileType = (fileType) => {
    const ext = fileType?.toLowerCase();
    switch (ext) {
      case "pdf":
        return <PictureAsPdfIcon color="error" />;
      case "jpg":
      case "jpeg":
      case "png":
      case "gif":
        return <ImageIcon color="info" />;
      case "doc":
      case "docx":
      case "txt":
        return <ArticleIcon color="primary" />;
      case "xlsx":
        return <FileSpreadsheet size={20} color="green" />;
      case "mp4":
      case "avi":
        return <PlayCircleIcon color="secondary" size={20} />; // or a video icon if you have
      default:
        return <DescriptionIcon color="primary" />;
    }
  };

  const handleVideoAction = async (url) => {
    setIsDownloadingVideo(true);

    try {
      // Check if video can be opened in new tab
      const response = await fetch(url, { method: "HEAD" });
      const contentType = response.headers.get("content-type");

      // If it's a valid video that can be played in browser, open in new tab
      if (response.ok && contentType && contentType.startsWith("video/")) {
        window.open(url, "_blank");
      } else {
        // Otherwise download it
        await downloadFile(url);
      }
    } catch (error) {
      console.error("Action failed:", error);
      // If check fails, try to download
      await downloadFile(url);
    }

    setIsDownloadingVideo(false);
  };

  const downloadFile = async (url) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = url.split("/").pop() || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error("Download failed:", error);
      // Final fallback - try opening in new tab
      window.open(url, "_blank");
    }
  };

  const handleFileClick = (att) => {
    if (
      att.isVideo ||
      att.fileType.toLowerCase() === "mp4" ||
      att.fileType.toLowerCase() === "avi"
    ) {
      handleVideoAction(att.url);
    } else {
      window.open(att.url, "_blank");
    }
  };

  const handleUpload = () => {
    const formData = new FormData();
    formData.append("upload", file);
    setUploadStatus("Uploading...");

    return invokeUploadFile(`${HOSTNAME}${REST_URLS.UPLOAD_FILES}`, formData)
      .then((response) => {
        if (response.status === 200) {
          toast.success("Uploaded Successfully");
          const url = response.data?.cleanUrl;
          addAttachmentInIncident(url);
          setFile(null);
          setUploadStatus("");
          loadData();
        } else {
          toast.error(response?.data?.message || "Upload Failed");
          setUploadStatus("");
        }
      })
      .catch(() => {
        setUploadStatus("Upload Failed");
        toast.error("Upload Failed");
      });
  };

  const handleCancel = () => setFile(null);
  const handleChange = (f) => setFile(f);

  return (
    <div>
      <div className="t-files">
        {allAttachments.length > 0 ? (
          allAttachments.map(
            (att, idx) =>
              att?.url?.startsWith("http") && (
                <div className="attachment-container" key={idx}>
                  <Box
                    sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}
                  >
                    <button
                      className="file-name"
                      onClick={() => handleFileClick(att)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        {getIconByFileType(att.fileType)}
                        {att.fileName}
                      </Box>
                    </button>
                    <p
                      style={{
                        color: "#9e9999",
                        fontSize: "12px",
                        fontWeight: 500,
                      }}
                    >
                      added on{" "}
                      {moment(details?.updatedAt || new Date()).format(
                        "DD/MM/YYYY"
                      )}
                    </p>
                  </Box>
                </div>
              )
          )
        ) : (
          <Typography>No Attachments</Typography>
        )}
      </div>
      {isDownloadingVideo && (
        <div
          style={{ display: "flex", alignItems: "center", marginTop: "10px" }}
        >
          <CircularProgress size="20px" sx={{ mr: 1 }} />
          Downloading Video...
        </div>
      )}

      {/* Upload section */}
      <div className="add-attachment-con">
        <p style={{ marginTop: "0px" }}>Add more attachments</p>
        <FileUploader
          handleChange={handleChange}
          name="file"
          types={fileTypes}
          label="Click to upload or drag and drop"
        >
          <div>
            <div className="drag-drop-uploder">
              <p>
                <span className="clr-text">Click to upload</span> or drag and
                drop
              </p>
              <p>PNG, JPG, Excel, PDF, MP4</p>
            </div>
          </div>
        </FileUploader>

        {file && (
          <div
            style={{
              marginTop: "16px",
              display: "flex",
              justifyContent: "center",
              width: "80%",
              alignItems: "center",
            }}
          >
            <p style={{ color: "gray" }}>{file?.name}</p>
            <IconButton onClick={handleUpload} color="primary">
              <CheckCircleOutlineIcon />
            </IconButton>
            <IconButton onClick={handleCancel}>
              <HighlightOffIcon />
            </IconButton>
          </div>
        )}
      </div>
    </div>
  );
};

export default TicketFiles;
