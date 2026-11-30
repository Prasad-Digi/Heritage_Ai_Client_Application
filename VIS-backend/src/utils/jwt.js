const jwt = require("jsonwebtoken");
const config = require("../config/config");

function generateToken(payload, expiresInMinutes) {
  return jwt.sign(payload, config.jwt.secret, { expiresIn: `${expiresInMinutes}m` });
}
function verifyToken(token) {
  return jwt.verify(token, config.jwt.secret);
}

module.exports = { generateToken, verifyToken };
