const Joi = require("joi");
const httpStatus = require("http-status");
const pick = require("../utils/pick");
const ApiError = require("../utils/ApiError");

const validate = (schema) => (req, res, next) => {
  const validSchema = pick(schema, ["params", "query", "body"]);
  const object = pick(req, Object.keys(validSchema));
  const { value, error } = Joi.compile(validSchema).validate(object, {
    abortEarly: false,
    errors: { label: "key" },
    convert: true,
    stripUnknown: true,
  });
  if (error) {
    const message = error.details.map((d) => d.message).join(", ");
    return next(new ApiError(httpStatus.BAD_REQUEST, message));
  }
  Object.assign(req, value);
  return next();
};

module.exports = validate;
