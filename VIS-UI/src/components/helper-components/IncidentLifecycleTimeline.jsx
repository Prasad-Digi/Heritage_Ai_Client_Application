import React from "react";
import {
  CheckCircle,
  Clock,
  User,
  FileText,
  AlertCircle,
  Calendar,
  Download,
} from "lucide-react";
import { Grid } from "@mui/material";
import { Card } from "../ui/card";
import { convertToCamelCaseFromUnderScore } from "../../utils/statusUtils";

export const IncidentLifecycleTimeline = ({
  lifecycleStages = [],
  details,
}) => {
  const formatDate = (dateString) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  const InfoBlock = ({
    icon: Icon,
    title,
    value,
    color = "text-gray-800",
    bg = "bg-gray-50",
  }) => {
    if (!value) return null;
    return (
      <div className={`flex items-start gap-3 p-3 ${bg} rounded-lg`}>
        <Icon className={`w-5 h-5 ${color}`} />
        <div>
          <p className={`font-medium ${color}`}>{title}</p>
          <p className="text-sm text-gray-600 whitespace-pre-line">{value}</p>
        </div>
      </div>
    );
  };
  const openVideoInNewTab = (url) => {
    const newWindow = window.open();
    if (newWindow) {
      newWindow.document.write(`
      <html>
        <head>
          <title>Video Playback</title>
        </head>
        <body style="margin:0; display:flex; justify-content:center; align-items:center; height:100vh; background:#000;">
          <video src="${url}" controls autoplay style="max-width:100%; max-height:100%;"></video>
        </body>
      </html>
    `);
      newWindow.document.close();
    }
  };

  const renderStageContent = (stage) => {
    switch (stage.stage) {
      case "Assignment and Acknowledgement":
        return (
          <div className="space-y-4">
            <InfoBlock
              icon={User}
              title="Assigned to"
              value={stage.assignment?.assignedTo?.userName}
              color="text-blue-600"
              bg="bg-blue-50"
            />
            <InfoBlock
              icon={CheckCircle}
              title="Acknowledged by"
              value={stage.assignment?.acknowledgedBy?.userName}
              color="text-green-600"
              bg="bg-green-50"
            />
            <InfoBlock
              icon={FileText}
              title="Comments"
              value={stage.assignment?.comments}
            />
          </div>
        );

      case "Investigation and Diagnosis":
        return (
          <div className="space-y-4">
            <InfoBlock
              icon={User}
              title="Investigated by"
              value={stage.investigation?.investigatedBy?.userName}
              color="text-purple-600"
              bg="bg-purple-50"
            />
            <InfoBlock
              icon={AlertCircle}
              title="Root Cause"
              value={stage.investigation?.rootCause}
              color="text-red-600"
              bg="bg-red-50"
            />
            <InfoBlock
              icon={FileText}
              title="Diagnosis Notes"
              value={stage.investigation?.diagnosisNotes}
            />
            {stage.investigation?.evidence?.length > 0 && (
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="font-medium text-gray-800 mb-2">Evidence</p>
                <div className="space-y-1">
                  {details?.evidenceVideos?.map((url, i) => {
                    const isVideo = url.match(/\.(mp4|webm|ogg)$/i);

                    const handleEvidenceClick = () => {
                      if (isVideo) {
                        openVideoInNewTab(url);
                      } else {
                        window.open(url, "_blank");
                      }
                    };

                    return (
                      <div key={i} className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-gray-600" />
                        <button
                          onClick={handleEvidenceClick}
                          className="text-blue-600 hover:underline text-sm"
                        >
                          Camera Evidence {i + 1}
                        </button>
                      </div>
                    );
                  })}
                  {stage.investigation.evidence.map((url, i) => {
                    const isVideo = url.match(/\.(mp4|webm|ogg)$/i);

                    const handleEvidenceClick = () => {
                      if (isVideo) {
                        openVideoInNewTab(url);
                      } else {
                        window.open(url, "_blank");
                      }
                    };

                    return (
                      <div key={i} className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-gray-600" />
                        <button
                          onClick={handleEvidenceClick}
                          className="text-blue-600 hover:underline text-sm"
                        >
                          Evidence {i + 1}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );

      case "Resolution and Recovery":
        return (
          <div className="space-y-4">
            <InfoBlock
              icon={User}
              title="Resolved by"
              value={stage.resolution?.resolvedBy?.userName}
              color="text-green-600"
              bg="bg-green-50"
            />
            {stage?.resolution?.resolutionType && (
              <div className="inline-block px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium">
                {stage?.resolution.resolutionType}
              </div>
            )}
            {stage?.resolution?.resolutionSummary && (
              <div className="p-3 bg-green-50 rounded-lg">
                <p className="font-medium text-green-800">Resolution Summary</p>
                <p className="text-green-700">
                  {stage.resolution.resolutionSummary}
                </p>
              </div>
            )}
            {stage?.resolution.verificationStatus && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg">
                <CheckCircle className="w-5 h-5 text-blue-600" />
                <div>
                  <p className="font-medium text-blue-800">
                    Verification Status
                  </p>
                  <p className="text-blue-600">
                    {stage?.resolution.verificationStatus}
                  </p>
                </div>
              </div>
            )}
            {stage?.resolution.verificationNotes && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="font-medium text-blue-800">Verification Notes</p>
                <p className="text-blue-700">
                  {stage?.resolution.verificationNotes}
                </p>
              </div>
            )}
            {stage.resolution?.documents?.length > 0 && (
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="font-medium text-gray-800 mb-2">Documents</p>
                <div className="space-y-2">
                  {stage.resolution.documents.map((doc, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 p-2 bg-white rounded border"
                    >
                      <Download className="w-4 h-4 text-gray-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {doc.fileName || `Document ${i + 1}`}
                        </p>
                        <p className="text-xs text-gray-500">{doc.fileType}</p>
                      </div>
                      <a
                        href={doc.url}
                        className="text-blue-600 hover:underline text-sm"
                      >
                        Download
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case "Closure and Review":
        return (
          <div className="space-y-4">
            {stage.closure.closedBy && (
              <div className="flex items-center gap-3 p-3 bg-purple-50 rounded-lg">
                <User className="w-5 h-5 text-purple-600" />
                <div>
                  <p className="font-medium text-purple-800">Closed by</p>
                  <p className="text-purple-600">
                    {stage.closure.closedBy.userName}
                  </p>
                  {stage.closure.closedBy.role && (
                    <p className="text-xs text-purple-500">
                      {stage.closure.closedBy.role}
                    </p>
                  )}
                </div>
              </div>
            )}
            {stage.closure.closureComments && (
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="font-medium text-gray-800">Closure Comments</p>
                <p className="text-gray-700">{stage.closure.closureComments}</p>
              </div>
            )}
            {stage.closure.lessonsLearned && (
              <div className="p-3 bg-yellow-50 rounded-lg">
                <p className="font-medium text-yellow-800">Lessons Learned</p>
                <p className="text-yellow-700">
                  {stage.closure.lessonsLearned}
                </p>
              </div>
            )}
            {stage.closure.preventiveActions &&
              stage.closure.preventiveActions.length > 0 && (
                <div className="p-3 bg-yellow-50 rounded-lg">
                  <p className="font-medium text-orange-800 mb-2">
                    Preventive Actions
                  </p>
                  <div className="space-y-1">
                    {stage.closure.preventiveActions.map((action, index) => (
                      <p
                        key={index}
                        className="text-orange-700 text-sm flex items-start"
                      >
                        <span className="w-2 h-2 bg-orange-400 rounded-full mt-2 flex-shrink-0"></span>
                        {action}
                      </p>
                    ))}
                  </div>
                </div>
              )}
          </div>
        );

      default:
        return null;
    }
  };

  if (!lifecycleStages || lifecycleStages.length === 0) {
    return <div className="text-center py-8 text-gray-500"></div>;
  }

  return (
    <div>
      <Card className="p-6 mt-4">
        <h2 className="text-2xl font-bold text-gray-900 mb-8">
          Incident Lifecycle Timeline
        </h2>

        <Grid container spacing={2}>
          {lifecycleStages.map((stage, index) => {
            if (stage?.status !== "PENDING") {
              return (
                <Grid size={{ md: 3 }} key={index}>
                  <div className="flex-1 bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden transform transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full">
                    <div
                      className={`px-6 py-4 bg-gradient-to-r ${
                        stage.status === "COMPLETED"
                          ? "from-green-50 to-green-100"
                          : stage.status === "IN_PROGRESS"
                          ? "from-blue-50 to-blue-100"
                          : "from-gray-50 to-gray-100"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-gray-900">
                          {stage.stage}
                        </h3>
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                            stage.status === "COMPLETED"
                              ? "bg-green-100 text-green-800"
                              : stage.status === "IN_PROGRESS"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {convertToCamelCaseFromUnderScore(stage.status)}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
                        {stage.startedOn && (
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            <span>Started: {formatDate(stage.startedOn)}</span>
                          </div>
                        )}
                        {stage.completedOn && (
                          <div className="flex items-center gap-1">
                            <CheckCircle className="w-4 h-4" />
                            <span>
                              Completed: {formatDate(stage.completedOn)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card content */}
                    <div className="px-6 py-4">{renderStageContent(stage)}</div>
                  </div>
                </Grid>
              );
            }
          })}
        </Grid>
      </Card>
    </div>
  );
};
