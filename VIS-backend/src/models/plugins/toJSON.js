function toJSON(schema) {
  schema.options.toJSON = Object.assign(schema.options.toJSON || {}, {
    transform(doc, ret) {
      ret.id = ret._id;
      // delete ret._id;
      delete ret.__v;
    }
  });
}
module.exports = toJSON;
