const mongoose = require("mongoose");
const { v4 } = require("uuid");
const toJSON = require("./plugins/toJSON");
const paginate = require("./plugins/paginate");

const IncidentSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    eventId: {
      type: String,
      unique: true,
      required: true,
    },
    orgId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    type: {
      type: String,
    },
    severity: {
      type: String,
      default: "High",
    },
    status: {
      type: String,
      enum: ["OPENED", "INVESTIGATING", "RESOLVED", "CLOSED"],
      default: "OPENED",
    },
    department: {
      type: String,
      ref: "Department",
    },
    category: {
      type: String,
      ref: "Category",
    },
    parent: {
      type: String,
      ref: "Category",
      default: null,
    },
    currentStage: {
      type: String,
      enum: [
        "Assignment and Acknowledgement",
        "Investigation and Diagnosis",
        "Resolution and Recovery",
        "Closure and Review",
        "Completed",
      ],
      required: true,
    },
    location: {
      type: String,
    },
    relatedCamera: {
      type: String,
      ref: "Camera",
    },
    immediateActionTaken: {
      type: String,
    },
    tags: {
      type: [String],
      default: [],
    },
    assignee: {
      type: String,
      ref: "User",
    },
    witness: {
      type: String,
    },
    evidenceVideos: {
      type: [String],
      default: [],
    },
    score: {
      type: Number,
    },
    description: {
      type: String,
    },
    occurredAt: {
      type: Date,
      default: new Date(),
    },
    // Stage 1: Assignment & Acknowledgement
    stage1: {
      name: {
        type: String,
        enum: ["Assignment and Acknowledgement"],
        default: "Assignment and Acknowledgement",
        required: true,
      },
      status: {
        type: String,
        enum: ["PENDING", "IN_PROGRESS", "COMPLETED"],
        default: "PENDING",
      },
      startedOn: {
        type: Date,
        default: new Date(),
      },
      completedOn: {
        type: Date,
      },
      assignedTo: {
        userId: {
          type: String,
          ref: "User",
        },
        userName: {
          type: String,
        },
      },
      acknowledgedBy: {
        userId: {
          type: String,
        },
        userName: {
          type: String,
        },
      },
      acknowledgementTimestamp: {
        type: Date,
      },
      comments: {
        type: String,
      },
    },

    // Stage 2: Investigation & Diagnosis
    stage2: {
      name: {
        type: String,
        enum: ["Investigation and Diagnosis"],
        default: "Investigation and Diagnosis",
        required: true,
      },
      status: {
        type: String,
        enum: ["PENDING", "IN_PROGRESS", "COMPLETED"],
        default: "PENDING",
      },
      startedOn: { type: Date },
      completedOn: { type: Date },
      investigatedBy: {
        userId: { type: String, ref: "User" },
        userName: { type: String },
      },
      rootCause: { type: String },
      evidence: { type: [String], default: [] },
      diagnosisNotes: { type: String },
    },

    // Stage 3: Resolution & Recovery
    stage3: {
      name: {
        type: String,
        enum: ["Resolution and Recovery"],
        default: "Resolution and Recovery",
        required: true,
      },
      status: {
        type: String,
        enum: ["PENDING", "IN_PROGRESS", "COMPLETED"],
        default: "PENDING",
      },
      startedOn: { type: Date },
      completedOn: { type: Date },
      resolvedBy: {
        userId: { type: String, ref: "User" },
        userName: { type: String },
      },
      resolutionSummary: { type: String },
      resolutionTimestamp: { type: Date },
      resolutionType: { type: String },
      documents: [
        {
          fileName: { type: String },
          fileType: { type: String },
          url: { type: String },
        },
      ],
      verificationStatus: { type: String },
      verificationNotes: { type: String },
    },

    // Stage 4: Closure & Review
    stage4: {
      name: {
        type: String,
        enum: ["Closure and Review"],
        default: "Closure and Review",
        required: true,
      },
      status: {
        type: String,
        enum: ["PENDING", "IN_PROGRESS", "COMPLETED"],
        default: "PENDING",
      },
      startedOn: {
        type: Date,
      },
      approvedByHOD: {
        type: Boolean,
        default: false,
      },
      completedOn: {
        type: Date,
      },
      closedBy: {
        userId: {
          type: String,
          ref: "User",
        },
        userName: {
          type: String,
        },
      },
      closureTimestamp: {
        type: Date,
      },
      closureComments: {
        type: String,
      },
      approvedBy: {
        type: String,
        ref: "User",
      },
      approvalTimestamp: {
        type: Date,
      },
      lessonsLearned: {
        type: String,
      },
      preventiveActions: {
        type: [String],
        default: [],
      },
    },
    pendingWithId: {
      type: String,
      ref: "User",
    },
    pendingWithUserName: {
      type: String,
    },
    archive: {
      type: Boolean,
      default: false,
    },
    evidenceMailSent: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true, _id: false }
);

IncidentSchema.plugin(toJSON);
IncidentSchema.plugin(paginate);
IncidentSchema.index({ _id: 1, orgId: 1 });
IncidentSchema.index({ orgId: 1, relatedCamera: 1, occurredAt: -1 });
IncidentSchema.index({ orgId: 1, status: 1, occurredAt: -1 });

const Incident = mongoose.model("Incident", IncidentSchema);
module.exports = Incident;
