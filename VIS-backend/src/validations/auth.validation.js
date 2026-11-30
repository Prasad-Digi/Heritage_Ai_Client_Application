const Joi = require("joi");

const register = {
  body: Joi.object().keys({
    orgId: Joi.number().integer().required(),
    name: Joi.string().min(2).max(50).required(),
    email: Joi.string()
      .email({ tlds: { allow: false } })
      .required(),
    password: Joi.string().min(8).required(),
  }),
};

const login = {
  body: Joi.object().keys({
    email: Joi.string()
      .email({ tlds: { allow: false } })
      .required(),
    password: Joi.string().required(),
  }),
};

const createOrganisation = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    prefix: Joi.string().required(),
    userName: Joi.string().required(),
    email: Joi.string().email().required(),
    password: Joi.string().required(),
    code: Joi.string().required(),
  }),
};

module.exports = {
  register,
  login,
  createOrganisation,
};
