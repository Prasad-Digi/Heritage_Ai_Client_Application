import React, { useContext, useEffect, useState } from "react";
import "../../styles/incident.scss";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Grid } from "@mui/material";
import BasicIncidentDetails from "./BasicIncidentDetails";
import { useNavigate, useParams } from "react-router-dom";
import { HOSTNAME, REST_URLS } from "../../utils/endpoints";
import { HTTP_METHODS, invokeApi } from "../../utils/http-service";
import moment from "moment";
import {
  APP_SECTIONS,
  convertCamelCaseToDisplayText,
  hasPermission,
  USER_PERMISSIONS,
} from "../../utils/statusUtils";
import { IncidentSeverityModal } from "../modals/IncidentSeverityModal";
import { toast } from "../ui/toast";
import { UserContext } from "../../context";
import SiFileUpload from "../../core/file-uploader/index";
import { Textarea } from "../ui/textarea";
import IncidentStageForm from "./incident-stage-form";
import { IncidentLifecycleTimeline } from "./IncidentLifecycleTimeline";
import TimelineAttachments from "./TimelineAttachments";
import { ArrowLeft, Pencil } from "lucide-react";
import { EditIncidentModal } from "../modals/EditIncidentModal";
const IncidentDetails = () => {
  const { id } = useParams();
  const [details, setDetails] = useState({});
  const { user } = useContext(UserContext);
  const [ticketSeverity, setTicketSeverity] = useState({
    isOpen: false,
    severity: "",
  });
  const [showAttachments, setShowAttachments] = useState(false);
  const [comment, setComment] = useState("");
  const [uploading, setUploading] = useState(false);
  const [editIncident, setEditIncident] = useState(false);
  const navigate = useNavigate();
  const loadData = () => {
    invokeApi(HTTP_METHODS.GET, `${HOSTNAME}${REST_URLS.INCIDENT}/${id}`, null)
      .then((response) => {
        if (response.message) {
          toast.error(response.message);
          return;
        } else {
          setDetails(response);
        }
      })
      .catch((err) => console.error(err));
  };

  const updateIncidentHandler = ({ data }) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.INCIDENT}/${details?._id}`,
      data
    ).then((res) => {
      if (res.message) {
        toast.error(res.message);
        loadData();
        return;
      } else {
        toast.success("Incident updated successfully");
        loadData();
      }
    });
  };

  const addComments = () => {
    if (!comment) return;
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.ADD_COMMENT}/${id}`, {
      comment: comment,
    })
      .then(() => {
        setComment("");
        loadData();
        toast.success("Comment added");
      })
      .catch(() => toast.error("Failed to add comment"));
  };

  const stageOrder = [
    "Assignment & Acknowledgement",
    "Investigation & Diagnosis",
    "Resolution & Recovery",
    "Closure & Review",
  ];
  const updateStageHandler = ({ data, status, currentStage }) => {
    invokeApi(
      HTTP_METHODS.PUT,
      `${HOSTNAME}${REST_URLS.INCIDENT_STAGE}/${details?.id}`,
      data
    ).then((res) => {
      if (res.message) {
        toast.info(res.message);
        loadData();
        // if (res?.incident) {
        //   debugger;
        //   updateIncidentHandler({ currentStage: currentStage, status: status });
        // }

        return;
      } else {
        loadData();
        return;
      }
    });
  };

  const STAGE_TO_STATUS_MAP = {
    "Assignment & Acknowledgement": "Open",
    "Investigation & Diagnosis": "Investigation",
    "Resolution & Recovery": "Resolved",
    "Closure & Review": "Closed",
  };

  const handleStageSubmit = (formData) => {
    const { stage, updateData } = formData?.data; // coming from Button onClick payload

    setDetails((prev) => {
      let newDetails = { ...prev };
      let updatedData = updateData;
      // ✅ Update current stage → COMPLETED
      updatedData = {
        ...updateData,
        status: "COMPLETED",
        completedOn: new Date().toISOString(),
      };

      // ✅ Find next stage key
      const stageOrder = ["stage1", "stage2", "stage3", "stage4"];
      const currentIndex = stageOrder.indexOf(stage);

      if (currentIndex !== -1 && currentIndex < stageOrder.length - 1) {
        const nextStage = stageOrder[currentIndex + 1];
        newDetails[nextStage] = {
          ...newDetails[nextStage],
          status: "IN_PROGRESS",
          startedOn: new Date().toISOString(),
        };

        newDetails.currentStage = newDetails[nextStage].name;
        newDetails.status = "OPENED"; // or map from stage if you want
      } else {
        // ✅ Last stage completed
        newDetails.currentStage = "Completed";
        newDetails.status = "CLOSED";
      }

      updateStageHandler({
        data: { stage: stage, updateData: updatedData },
        status: newDetails.status,
        currentStage: newDetails.currentStage,
      });
    });
  };
  const normalizeStages = (incident) => {
    if (!incident) return [];

    const stages = ["stage1", "stage2", "stage3", "stage4"];

    return stages
      .map((key) => {
        const stage = incident[key];
        if (!stage) return null;

        return {
          stage: stage.name, // "Assignment and Acknowledgement"
          status: stage.status, // PENDING / IN_PROGRESS / COMPLETED
          startedOn: stage.startedOn,
          completedOn: stage.completedOn,
          assignment:
            stage.assignedTo || stage.acknowledgedBy
              ? {
                  assignedTo: stage.assignedTo,
                  acknowledgedBy: stage.acknowledgedBy,
                  comments: stage.comments,
                }
              : null,
          investigation:
            stage.investigatedBy || stage.evidence
              ? {
                  investigatedBy: stage.investigatedBy,
                  evidence: stage.evidence,
                  rootCause: stage.rootCause,
                  diagnosisNotes: stage.diagnosisNotes,
                }
              : null,
          resolution:
            stage.resolvedBy || stage.documents
              ? {
                  resolvedBy: stage.resolvedBy,
                  documents: stage.documents,
                  resolutionSummary: stage.resolutionSummary,
                  ...stage,
                }
              : null,
          closure:
            stage.closedBy || stage.preventiveActions
              ? {
                  closedBy: stage.closedBy,
                  approvedByHOD: stage.approvedBy,
                  preventiveActions: stage.preventiveActions,
                  ...stage,
                }
              : null,
        };
      })
      .filter(Boolean); // remove nulls
  };
  const addAttachmentInIncident = (url) => {
    if (!url) return;
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.ADD_ATT}/${id}`, {
      attachmentUrl: url,
    })
      .then(() => {
        if (res.message) {
          toast.error(res.message);
        } else {
          setUploading(false);
          toast.success("Attachment added");
        }
        loadData();
      })
      .catch((err) => toast.error("Failed to add Attachment", err));
  };
  useEffect(() => {
    loadData();
  }, []);

  return (
    <div>
      {!showAttachments && (
        <div>
          <Grid container spacing={3}>
            <Grid item size={{ md: 8.5, xs: 12 }}>
              <Card className="p-6 ">
                <div className="flex justify-between items-center">
                  <div>
                    <div className="flex items-center">
                      <ArrowLeft
                        className="mr-2"
                        onClick={() => {
                          navigate("/incidents");
                        }}
                      />
                      <h2 className="text-xl font-bold">
                        {details?._id} - {details?.title}
                      </h2>
                      {(hasPermission(
                        user,
                        APP_SECTIONS.INCIDENTS,
                        USER_PERMISSIONS.ADMIN
                      ) ||
                        hasPermission(
                          user,
                          APP_SECTIONS.INCIDENTS,
                          USER_PERMISSIONS.WRITE
                        )) &&
                        details?.status !== "CLOSED" && (
                          <Pencil
                            className="w-4 ml-2 cursor-pointer"
                            style={{ cursor: "pointer" }}
                            onClick={() => setEditIncident(true)}
                          />
                        )}
                    </div>
                    <p className="text-sm text-gray-500">
                      Reported on{" "}
                      {moment(details?.createdAt).format("DD/MM/YYYY, hh:mm A")}
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <Badge className="bg-red-500 text-white">
                      {convertCamelCaseToDisplayText(details?.status)}
                    </Badge>
                    <Badge className="bg-yellow-500 text-white">
                      {convertCamelCaseToDisplayText(details?.severity)}
                    </Badge>
                  </div>
                </div>

                {/* Metadata */}
                <div>
                  <Card className="col-span-2 p-4">
                    <BasicIncidentDetails details={details} />
                  </Card>
                </div>
              </Card>

              {(hasPermission(
                user,
                APP_SECTIONS.INCIDENTS,
                USER_PERMISSIONS.WRITE
              ) ||
                hasPermission(
                  user,
                  APP_SECTIONS.INCIDENTS,
                  USER_PERMISSIONS.ADMIN
                )) &&
                details?.status !== "CLOSED" &&
                details?.currentStage !== "Completed" && (
                  <Card className="p-6 mt-4">
                    <h3 className="text-xl font-bold">
                      Stage: {details?.currentStage}
                    </h3>
                    <Card className="col-span-2 p-4">
                      <IncidentStageForm
                        details={details}
                        onSubmit={(data) => handleStageSubmit({ data })}
                      />
                    </Card>
                  </Card>
                )}
            </Grid>

            {/* Sidebar */}
            <Grid item size={{ md: 3.5, xs: 12 }}>
              <Card className="p-6 ">
                <div className="updated-on-date">
                  Updated on{" "}
                  {moment(details?.updatedAt).format("DD/MM/YYYY hh:mm A")}
                </div>
                <Grid container sx={{ display: "flex", alignItems: "center" }}>
                  <Grid item size={{ md: 6 }}>
                    <p className="font-medium">Severity</p>
                  </Grid>
                  <Grid item size={{ md: 6 }}>
                    <div
                      className="severity-val"
                      onClick={() => {
                        if (
                          (hasPermission(
                            user,
                            APP_SECTIONS.INCIDENTS,
                            USER_PERMISSIONS.WRITE
                          ) ||
                            hasPermission(
                              user,
                              APP_SECTIONS.INCIDENTS,
                              USER_PERMISSIONS.ADMIN
                            )) &&
                          details.status !== "CLOSED"
                        ) {
                          setTicketSeverity({
                            isOpen: true,
                            severity: details?.severity,
                          });
                        }
                      }}
                    >
                      {details?.severity || "N/A"}
                    </div>
                  </Grid>
                </Grid>

                {(hasPermission(
                  user,
                  APP_SECTIONS.INCIDENTS,
                  USER_PERMISSIONS.WRITE
                ) ||
                  hasPermission(
                    user,
                    APP_SECTIONS.INCIDENTS,
                    USER_PERMISSIONS.ADMIN
                  )) &&
                  details?.status !== "CLOSED" && (
                    <div className="mt-4">
                      <p className="font-medium mb-2">Add Comment</p>
                      <Textarea
                        value={comment}
                        placeholder="Add Comments"
                        onChange={(e) => setComment(e.target.value)}
                        className="w-full mb-4"
                        style={{ height: "150px" }}
                      />
                      <div className="add-comment-bts flex gap-2 justify-between">
                        <Button
                          onClick={addComments}
                          disabled={!comment}
                          className="w-[50%]"
                          style={{ width: "48%" }}
                        >
                          Add Comment
                        </Button>
                        <div style={{ width: "48%" }}>
                          <SiFileUpload
                            id={id}
                            callBack={(url) => {
                              setUploading(true);
                              addAttachmentInIncident(url?.cleanUrl);
                              loadData();
                            }}
                            url={`${HOSTNAME}${REST_URLS.UPLOAD_FILES}`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                <p className="form-header"> Attachments & Conversations</p>
                <Button onClick={() => setShowAttachments(true)}>
                  See attachments and Conversations
                </Button>
              </Card>
            </Grid>
          </Grid>
          {details?.currentStage !== "Assignment and Acknowledgement" && (
            <IncidentLifecycleTimeline
              lifecycleStages={normalizeStages(details)}
              details={details}
            />
          )}
        </div>
      )}

      {showAttachments && (
        <>
          <div className="flex items-center ml-2 mb-4">
            <ArrowLeft
              className="mr-2"
              onClick={() => {
                setShowAttachments(false);
              }}
            />
            <h2 className="text-xl font-bold cursor-pointer">
              {details?.id} - {details?.title}
            </h2>
          </div>

          <TimelineAttachments
            details={details}
            loadData={loadData}
            addAttachmentInIncident={addAttachmentInIncident}
          />
        </>
      )}

      <IncidentSeverityModal
        isOpen={ticketSeverity.isOpen}
        onClose={() => setTicketSeverity({ isOpen: false, severity: "" })}
        onSubmit={(data) => {
          updateIncidentHandler({ data: { severity: data.severity } });
          setTicketSeverity({ isOpen: false, severity: "" });
        }}
        incident={ticketSeverity.severity}
      />
      <EditIncidentModal
        isOpen={editIncident}
        onClose={() => setEditIncident(false)}
        incident={details}
        onSubmit={updateIncidentHandler}
      />
    </div>
  );
};

export default IncidentDetails;
