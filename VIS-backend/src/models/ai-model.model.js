const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");
const AutoIncrement = require("mongoose-sequence")(mongoose);

const aiModelSchema = mongoose.Schema(
  {
    _id: {
      type: String,
      default: v4,
    },
    org: { type: String, ref: "Organisation" },
    name: { type: String, required: true, unique: true }, // e.g. "fire_smoke"
    onnx: { type: String, required: true }, // path to ONNX/PT file
    input_size: {
      type: [Number], // [width, height]
      validate: {
        validator: (arr) => arr.length === 2,
        message: "input_size must be an array of two numbers [width, height]",
      },
      required: true,
    },
    conf: { type: Number, default: 0.4 }, // confidence threshold
    iou: { type: Number, default: 0.45 }, // IOU threshold
    labels: [{ type: String }], // e.g. ["fire", "smoke"]
    target_fps: { type: Number, default: 8 }, // inference FPS
  },
  {
    timestamps: true,
  }
);

aiModelSchema.plugin(toJSON);
aiModelSchema.plugin(paginate);
aiModelSchema.plugin(AutoIncrement, { id: "ai_model" });

const AIModel = mongoose.model("AIModel", aiModelSchema);

module.exports = AIModel;
