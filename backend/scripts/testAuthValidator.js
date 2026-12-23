// Improvement 23: Moved from src/validators/testAuthValidator.js
// Run from backend/ directory: node scripts/testAuthValidator.js

const { registerSchema, loginSchema } = require("../src/validators/authValidator");

const validRegisterData = {
  firstName: "John",
  lastName: "Doe",
  email: "JOHN@EXAMPLE.COM",
  password: "StrongPassword123",
};

const invalidRegisterData = {
  firstName: "",
  lastName: "D",
  email: "invalid-email",
  password: "123",
};

const validResult = registerSchema.safeParse(validRegisterData);

const invalidResult = registerSchema.safeParse(invalidRegisterData);

console.log("Valid registration:", validResult.success);

console.log("Invalid registration:", invalidResult.success);

if (!invalidResult.success) {
  console.log(invalidResult.error.issues);
}

const loginResult = loginSchema.safeParse({
  email: "john@example.com",
  password: "StrongPassword123",
});

console.log("Valid login:", loginResult.success);
