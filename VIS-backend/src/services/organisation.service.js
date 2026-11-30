const Organisation = require("../models/organisation.model");
const { paginate } = require("../models/plugins");

const createOrganisation = async (data) => {
  const org = await Organisation.create(data);
  return org;
};
const listOrg = (filter, options) => Organisation.paginate(filter, options);

const getOrgByFilter = async (filter) => {
  const org = await Organisation.findOne(filter);
  return org;
};

module.exports = {
  createOrganisation,
  listOrg,
  getOrgByFilter,
};
