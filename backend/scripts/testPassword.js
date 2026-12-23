// Improvement 23: Moved from src/utils/testPassword.js
// Run from backend/ directory: node scripts/testPassword.js

const { hashPassword, comparePassword } = require("../src/utils/password");

const test = async () => {
  const password = "TestPassword123!";

  const hash = await hashPassword(password);

  console.log("Hash generated:", hash);

  const correctPassword = await comparePassword(password, hash);

  console.log("Correct password:", correctPassword);

  const wrongPassword = await comparePassword("WrongPassword", hash);

  console.log("Wrong password:", wrongPassword);
};

test();
