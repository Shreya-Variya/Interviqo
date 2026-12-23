const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const config = require("../config/env");

const generateAccessToken = (payload) => {
  return jwt.sign(payload, config.jwtAccessSecret, {
    expiresIn: config.jwtAccessExpiresIn,
  });
};

const generateRefreshToken = (payload, expiresIn) => {
  const tokenPayload = {
    ...payload,
    jti: crypto.randomBytes(16).toString("hex"),
  };
  return jwt.sign(tokenPayload, config.jwtRefreshSecret, {
    expiresIn: expiresIn || config.jwtRefreshExpiresIn,
  });
};

const verifyAccessToken = (token) => {
  return jwt.verify(token, config.jwtAccessSecret);
};

const verifyRefreshToken = (token) => {
  return jwt.verify(token, config.jwtRefreshSecret);
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
