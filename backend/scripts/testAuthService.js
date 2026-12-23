// Improvement 23: Moved from src/services/testAuthService.js
// Run from backend/ directory: node scripts/testAuthService.js

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const connectDB = require("../src/config/db");

const { registerUser } = require("../src/services/authService");

const test = async () => {
  try {
    await connectDB();

    const result = await registerUser({
      firstName: "Test",
      lastName: "User",
      email: "test@example.com",
      password: "TestPassword123",
    });

    console.log("Registration successful");

    console.log("User ID:", result.user._id);
    console.log("Role:", result.user.role);
    console.log(
      "Password stored as hash:",
      result.user.password !== "TestPassword123",
    );
    console.log("Access token generated:", !!result.accessToken);
    console.log("Refresh token generated:", !!result.refreshToken);
  } catch (error) {
    console.error("Registration failed:", error.message);
  }
};

test();
