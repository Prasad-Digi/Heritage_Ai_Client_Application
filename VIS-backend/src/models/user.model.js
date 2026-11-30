const mongoose = require("mongoose");
const { v4 } = require("uuid");
const { toJSON, paginate } = require("./plugins");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema(
  {
    _id: { type: String, default: v4 },
    orgId: { type: String, ref: "Organisation", required: true },
    code: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, private: true },
    name: { type: String, required: true },
    roleId: { type: String, ref: "Role" },
    shiftId: { type: String, ref: "Shifts", default: null },
    isEmailVerified: { type: Boolean, default: false },
    department: { type: String, ref: "Department", required: true },
    branch: { type: String, trim: true, default: "" },
    phoneNumber: { type: String },
    sendWelcomeEmail: { type: Boolean, default: false },
    firstLogin: { type: Boolean, default: false },
    requirePasswordChange: { type: Boolean, default: false },
    notes: { type: String },
    lastLogin: { type: Date },
    archive: { type: Boolean, default: false },
  },
  { timestamps: true, _id: false }
);
UserSchema.plugin(toJSON);
UserSchema.plugin(paginate);
// UserSchema.plugin(AutoIncrement, { id: "user_seq", inc_field: "_id" });
UserSchema.index({ orgId: 1, code: 1 }, { unique: true });

UserSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
UserSchema.methods.isPasswordMatch = async function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model("User", UserSchema);
