async function paginate(filter, options) {
  let sort = options.sortBy
    ? options.sortBy.split(",").map((s) => (s.includes(":") ? (s.endsWith(":desc") ? "-" : "") + s.split(":")[0] : s)).join(" ")
    : "createdAt";

  const limit = options.limit && parseInt(options.limit, 10) > 0 ? parseInt(options.limit, 10) : 10;
  const page = options.page && parseInt(options.page, 10) > 0 ? parseInt(options.page, 10) : 1;
  const skip = (page - 1) * limit;

  const countPromise = this.countDocuments(filter).exec();
  let docsPromise = this.find(filter).sort(sort).skip(skip).limit(limit);
  if (options.populate) {
    if (typeof options.populate === "string") {
      // Handle comma-separated string
      options.populate.split(",").forEach((p) => {
        docsPromise = docsPromise.populate(p.trim());
      });
    } else if (Array.isArray(options.populate)) {
      // Handle array of populate objects
      options.populate.forEach((pop) => {
        docsPromise = docsPromise.populate(pop);
      });
    } else if (typeof options.populate === "object") {
      // Handle single nested populate object
      docsPromise = docsPromise.populate(options.populate);
    }
  }
  docsPromise = docsPromise.exec();

  const [totalResults, results] = await Promise.all([countPromise, docsPromise]);
  const totalPages = Math.ceil(totalResults / limit);
  return { results, page, limit, totalPages, totalResults };
}

function paginatePlugin(schema) {
  schema.statics.paginate = paginate;
}
module.exports = paginatePlugin;
