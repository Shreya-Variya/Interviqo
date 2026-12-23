// Improvement 23: Moved from src/utils/testToken.js
// Run from backend/ directory: node scripts/testToken.js

const {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} = require("../src/utils/token");

const testPayload = {
  userId: "123456789",
  role: "RECRUITER",
  companyId: "987654321",
};

const accessToken = generateAccessToken(testPayload);

const refreshToken = generateRefreshToken(testPayload);

console.log("Access token generated:", !!accessToken);
console.log("Refresh token generated:", !!refreshToken);

const accessPayload = verifyAccessToken(accessToken);

const refreshPayload = verifyRefreshToken(refreshToken);

console.log("Access payload:", accessPayload);
console.log("Refresh payload:", refreshPayload);
