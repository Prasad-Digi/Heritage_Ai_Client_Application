import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Video,
  Image,
  Download,
  PlayCircle,
  Film,
  FileVideo,
} from "lucide-react";
import { CircularProgress } from "@mui/material";

export function EvidenceMediaModal({
  isOpen,
  onClose,
  evidenceMedia = [],
  data,
}) {
  const [isDownload, setIsDownload] = useState(false);
  const [downloadingIndex, setDownloadingIndex] = useState(null);
  const [videoErrors, setVideoErrors] = useState({});

  const handleDownload = async (url, filename, index) => {
    setDownloadingIndex(index);
    setIsDownload(true);
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename || url.split("/").pop() || "download";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error("Download failed:", error);
      // Fallback to opening in new tab if direct download fails
      window.open(url, "_blank");
    }
    setDownloadingIndex(null);
  };

  const getFileName = (url) => {
    return url.split("/").pop() || "file";
  };

  const isVideo = (file) => {
    return file?.match(/\.(mp4|mov|avi|webm|mkv)$/i);
  };

  const isImage = (file) => {
    return file?.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/i);
  };

  const handleVideoError = (index) => {
    setVideoErrors((prev) => ({ ...prev, [index]: true }));
  };

  const isToday = (dateString) => {
    const givenDate = new Date(dateString);
    const today = new Date();
    return (
      givenDate.getFullYear() === today.getFullYear() &&
      givenDate.getMonth() === today.getMonth() &&
      givenDate.getDate() === today.getDate()
    );
  };

  const ProcessingLoader = () => {
    return (
      <div className="text-center py-16 px-4">
        <div className="processing-loader"></div>

        <div className="space-y-2 mb-12">
          <h3 className="text-xl font-semibold text-gray-900">
            Processing Evidences
          </h3>
          <p className="text-gray-500 max-w-sm mx-auto">
            Evidences are being uploaded. This may take a few moments.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="relative h-48 bg-gradient-to-br from-gray-100 to-gray-200 rounded-xl overflow-hidden"
            >
              <div
                className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 to-transparent animate-shimmer"
                style={{
                  animationDelay: `${i * 0.1}s`,
                }}
              ></div>

              <div className="absolute inset-0 flex items-center justify-center">
                {i % 2 === 0 ? (
                  <Film className="h-8 w-8 text-gray-300" />
                ) : (
                  <Image className="h-8 w-8 text-gray-300" />
                )}
              </div>
            </div>
          ))}
        </div>

        <style>{`
          @keyframes shimmer {
            100% {
              transform: translateX(100%);
            }
          }
          .animate-shimmer {
            animation: shimmer 2s infinite;
          }
        `}</style>
      </div>
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={() => {
        onClose();
        setVideoErrors({});
      }}
    >
      <DialogContent
        className="max-w-4xl max-h-[80%] overflow-auto p-0"
        style={{ maxHeight: "90%" }}
      >
        <DialogHeader className="sticky top-0 bg-white z-10 border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-gray-900">
            <Video className="h-5 w-5 text-blue-600" />
            Evidence Media
          </DialogTitle>
          <DialogDescription className="text-gray-500">
            View and download all recorded evidence (videos & photos)
          </DialogDescription>
        </DialogHeader>

        <div className="p-6">
          {evidenceMedia.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {evidenceMedia.map((file, index) => (
                <div
                  key={index}
                  className="relative group rounded-xl overflow-hidden shadow-sm border border-gray-200 hover:shadow-md transition-all"
                >
                  {isVideo(file) ? (
                    videoErrors[index] ? (
                      // Show fallback UI if video fails to load
                      <div className="flex flex-col items-center justify-center h-56 bg-gradient-to-br from-gray-50 to-gray-100 p-4">
                        <FileVideo className="h-12 w-12 text-blue-600 mb-3" />
                        <p className="text-sm font-medium text-gray-700 text-center mb-3 px-2 line-clamp-2">
                          {getFileName(file)}
                        </p>
                        <button
                          onClick={() =>
                            handleDownload(file, getFileName(file), index)
                          }
                          disabled={downloadingIndex === index}
                          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg transition-colors"
                        >
                          {downloadingIndex === index ? (
                            <CircularProgress
                              size="20px"
                              sx={{ color: "white" }}
                            />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          <span className="text-sm font-medium">
                            {downloadingIndex === index
                              ? "Downloading..."
                              : "Download"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      // Show video preview if available
                      <>
                        <div className="relative h-56 bg-black">
                          <video
                            className="w-full h-full object-contain"
                            controls
                            preload="metadata"
                            onError={() => handleVideoError(index)}
                          >
                            <source src={file} type="video/mp4" />
                            Your browser does not support the video tag.
                          </video>
                        </div>
                        {/* <div className="p-3 bg-white border-t">
                          <p className="text-sm font-medium text-gray-700 text-center mb-2 line-clamp-1">
                            {getFileName(file)}
                          </p>
                          <button
                            onClick={() =>
                              handleDownload(file, getFileName(file), index)
                            }
                            disabled={downloadingIndex === index}
                            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg transition-colors"
                          >
                            {downloadingIndex === index ? (
                              <CircularProgress
                                size="20px"
                                sx={{ color: "white" }}
                              />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                            <span className="text-sm font-medium">
                              {downloadingIndex === index
                                ? "Downloading..."
                                : "Download"}
                            </span>
                          </button>
                        </div> */}
                      </>
                    )
                  ) : isImage(file) ? (
                    <>
                      <button
                        onClick={() =>
                          handleDownload(file, getFileName(file), index)
                        }
                        disabled={downloadingIndex === index}
                        className="absolute top-4 right-3 z-10 bg-white hover:bg-blue-50 text-gray-700 hover:text-blue-600 p-2 rounded-full shadow-md transition cursor-pointer disabled:bg-gray-300"
                        title="Download"
                        style={{ cursor: "pointer" }}
                      >
                        {downloadingIndex === index ? (
                          <CircularProgress
                            size="16px"
                            sx={{ color: "gray" }}
                          />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                      <img
                        src={file}
                        alt={`Evidence ${index + 1}`}
                        className="w-full h-56 object-cover bg-gray-100"
                      />
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-56 bg-gray-100 text-gray-400">
                      <PlayCircle className="h-10 w-10 mb-2" />
                      <p className="text-sm">Unsupported file</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : isToday(data?.createdAt) ? (
            <ProcessingLoader />
          ) : (
            <div className="text-center py-16">
              <Image className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No evidence media available</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
