import React, { useState, useEffect } from "react";
import { Avatar, Box, Grid, Typography } from "@mui/material";
import { MessageSquareText } from "lucide-react";
import moment from "moment";
import { getAvatarColor } from "../../utils/statusUtils";
import TicketFiles from "./TicketFiles";

const TicketAttachments = ({
  details,
  loadData,
  timeline,
  addAttachmentInIncident,
}) => {
  const [showAllComments, setShowAllComments] = useState(false);

  // Use incident comments from details
  const comments = details?.comments || [];

  const commentsToShow = showAllComments ? comments : comments.slice(0, 3); // first 3 comments

  const handleShowAllComments = () => {
    setShowAllComments(true);
  };

  useEffect(() => {
    // scroll to top on load
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <div>
      <Grid container spacing={2}>
        {/* Attachments Section */}
        <Grid item size={{ md: 6 }} className="page-load">
          <div
            className="form-con hide-scrollbar"
            style={{ maxHeight: "80vh" }}
          >
            <p className="form-header">Attachments</p>
            <TicketFiles
              details={details}
              loadData={loadData}
              addAttachmentInIncident={addAttachmentInIncident}
            />
          </div>
        </Grid>

        {/* Comments Section */}
        <Grid item size={{ md: 6 }} className="page-load">
          <div
            className="form-con hide-scrollbar"
            style={{ maxHeight: "70vh" }}
          >
            <p className="form-header">Comments</p>
            <div className="gray-bg-con">
              <MessageSquareText
                size={24}
                style={{ color: "#001a53", marginRight: "15px" }}
              />
              <p>Comments</p>
            </div>

            {commentsToShow.length > 0 ? (
              commentsToShow.map((line, index) => {
                console.log(line);
                const name = line?.createdBy?.name;
                return (
                  <div key={line.commentId || index}>
                    <div className="comment-con">
                      <Avatar
                        sx={{
                          bgcolor: getAvatarColor(name?.[0]),
                          marginRight: 2,
                        }}
                        title={name}
                      >
                        <Box sx={{ marginTop: "1px", marginLeft: "1px" }}>
                          {name?.[0]?.toUpperCase()}
                        </Box>
                      </Avatar>
                      <div>
                        <p className="primary-text">{line.comment}</p>
                        <p style={{ color: "#1B1F26B8", marginTop: "5px" }}>
                          added on {moment(line.timestamp).format("DD/MM/YYYY")}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <Typography
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  mt: 5,
                  mb: 10,
                }}
              >
                No Comments
              </Typography>
            )}

            {comments.length > 3 && !showAllComments && (
              <div onClick={handleShowAllComments} className="load-more-btn">
                Load More
              </div>
            )}
          </div>
        </Grid>
      </Grid>
    </div>
  );
};

export default TicketAttachments;
