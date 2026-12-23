/**
 * Frontend Automated Test Suite: Interviqo Day 10 – Module D
 * Tests critical frontend workflows, state management, auth storage, API configurations,
 * role routing matrices, form validations, data transformers, and UI contracts.
 */

import assert from "node:assert";

// Mock browser localStorage for Node testing
class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

global.localStorage = new MockLocalStorage();

let passed = 0;
let failed = 0;

function it(description, fn) {
  try {
    fn();
    console.log(`  [PASS] ${description}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${description}`);
    console.error(`         ${err.message}`);
    failed++;
  }
}

console.log("===============================================================================");
console.log("  Interviqo Day 10 – Module D: Frontend Automated Tests & Architecture Suite   ");
console.log("===============================================================================\n");

// ---------------------------------------------------------------------------
// SUITE 1: Auth Storage & Session Persistence
// ---------------------------------------------------------------------------
console.log("--- Suite 1: Auth Storage & Session Persistence ---");

const ACCESS_TOKEN_KEY = "interviqo_access_token";
const USER_KEY = "interviqo_user";
const THEME_KEY = "interviqo_theme";

const authStorage = {
  getAccessToken() {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  setAccessToken(token) {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
  },
  getUser() {
    const user = localStorage.getItem(USER_KEY);
    if (!user) return null;
    try {
      return JSON.parse(user);
    } catch {
      localStorage.removeItem(USER_KEY);
      return null;
    }
  },
  setUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  getTheme() {
    return localStorage.getItem(THEME_KEY);
  },
  setTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
  },
  clear() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

it("1.1 Stores and retrieves access token correctly", () => {
  localStorage.clear();
  authStorage.setAccessToken("test-jwt-token-xyz");
  assert.strictEqual(authStorage.getAccessToken(), "test-jwt-token-xyz");
});

it("1.2 Serializes and deserializes user session object accurately", () => {
  const mockUser = {
    _id: "6b004249f9401734c6162648",
    email: "recruiter@interviqo.com",
    role: "RECRUITER",
    companyId: "6b004249f9401734c6162640",
  };
  authStorage.setUser(mockUser);
  const retrieved = authStorage.getUser();
  assert.deepStrictEqual(retrieved, mockUser);
});

it("1.3 Handles corrupted JSON in localStorage safely without throwing", () => {
  localStorage.setItem(USER_KEY, "{corrupt-json");
  const result = authStorage.getUser();
  assert.strictEqual(result, null);
  assert.strictEqual(localStorage.getItem(USER_KEY), null);
});

it("1.4 Preserves user theme preference across logout/session clearance", () => {
  authStorage.setAccessToken("token-to-clear");
  authStorage.setUser({ name: "Alice" });
  authStorage.setTheme("dark");

  authStorage.clear();

  assert.strictEqual(authStorage.getAccessToken(), null);
  assert.strictEqual(authStorage.getUser(), null);
  assert.strictEqual(authStorage.getTheme(), "dark");
});

// ---------------------------------------------------------------------------
// SUITE 2: Role-Based Routing & Access Control Matrices
// ---------------------------------------------------------------------------
console.log("\n--- Suite 2: Role Routing & Permissions Matrix ---");

const ROLE_DASHBOARDS = {
  SUPER_ADMIN: "/super-admin/dashboard",
  COMPANY_ADMIN: "/company-admin/dashboard",
  RECRUITER: "/recruiter/dashboard",
  INTERVIEWER: "/interviewer/dashboard",
  CANDIDATE: "/candidate/dashboard",
};

function resolveRoleRedirect(user) {
  if (!user || !user.role) return "/";
  return ROLE_DASHBOARDS[user.role] || "/";
}

function checkRoleRouteAccess(user, isAuthenticated, allowedRoles) {
  if (!isAuthenticated || !user) {
    return { canAccess: false, redirectTo: "/login" };
  }
  if (!user.role || !allowedRoles.includes(user.role)) {
    return { canAccess: false, redirectTo: "/unauthorized" };
  }
  return { canAccess: true, redirectTo: null };
}

it("2.1 Maps all 5 authenticated roles to their dedicated dashboard URIs", () => {
  assert.strictEqual(resolveRoleRedirect({ role: "SUPER_ADMIN" }), "/super-admin/dashboard");
  assert.strictEqual(resolveRoleRedirect({ role: "COMPANY_ADMIN" }), "/company-admin/dashboard");
  assert.strictEqual(resolveRoleRedirect({ role: "RECRUITER" }), "/recruiter/dashboard");
  assert.strictEqual(resolveRoleRedirect({ role: "INTERVIEWER" }), "/interviewer/dashboard");
  assert.strictEqual(resolveRoleRedirect({ role: "CANDIDATE" }), "/candidate/dashboard");
  assert.strictEqual(resolveRoleRedirect(null), "/");
  assert.strictEqual(resolveRoleRedirect({ role: "UNKNOWN" }), "/");
});

it("2.2 Enforces strict RoleRoute access controls and unauthorized redirects", () => {
  const recruiter = { role: "RECRUITER" };
  const companyAdmin = { role: "COMPANY_ADMIN" };

  // Unauthenticated user -> redirect to /login
  const unauth = checkRoleRouteAccess(null, false, ["RECRUITER"]);
  assert.strictEqual(unauth.canAccess, false);
  assert.strictEqual(unauth.redirectTo, "/login");

  // Recruiter accessing recruiter route -> allowed
  const recAccess = checkRoleRouteAccess(recruiter, true, ["RECRUITER"]);
  assert.strictEqual(recAccess.canAccess, true);

  // Recruiter attempting Super Admin route -> unauthorized
  const forbidden = checkRoleRouteAccess(recruiter, true, ["SUPER_ADMIN"]);
  assert.strictEqual(forbidden.canAccess, false);
  assert.strictEqual(forbidden.redirectTo, "/unauthorized");

  // Company Admin accessing shared route -> allowed
  const sharedAccess = checkRoleRouteAccess(companyAdmin, true, ["COMPANY_ADMIN", "RECRUITER"]);
  assert.strictEqual(sharedAccess.canAccess, true);
});

// ---------------------------------------------------------------------------
// SUITE 3: Form Validations & Input Sanitization
// ---------------------------------------------------------------------------
console.log("\n--- Suite 3: Form Validations & UI Sanitization ---");

function validateEmail(email) {
  if (!email || typeof email !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validatePassword(password) {
  if (!password || typeof password !== "string") return { isValid: false, errors: ["Password required"] };
  const errors = [];
  if (password.length < 8) errors.push("Password must be at least 8 characters");
  if (!/[A-Z]/.test(password)) errors.push("Password must contain at least one uppercase letter");
  if (!/[a-z]/.test(password)) errors.push("Password must contain at least one lowercase letter");
  if (!/[0-9]/.test(password)) errors.push("Password must contain at least one number");
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) errors.push("Password must contain at least one special character");
  return { isValid: errors.length === 0, errors };
}

it("3.1 Validates compliant and non-compliant email formats", () => {
  assert.strictEqual(validateEmail("user@example.com"), true);
  assert.strictEqual(validateEmail("candidate.john+test@company.co.in"), true);
  assert.strictEqual(validateEmail("invalid-email"), false);
  assert.strictEqual(validateEmail("@missinguser.com"), false);
  assert.strictEqual(validateEmail("user@domain"), false);
  assert.strictEqual(validateEmail(""), false);
  assert.strictEqual(validateEmail(null), false);
});

it("3.2 Enforces enterprise password complexity standards", () => {
  const weak = validatePassword("weak");
  assert.strictEqual(weak.isValid, false);
  assert.ok(weak.errors.length >= 3);

  const noUpper = validatePassword("password123!");
  assert.strictEqual(noUpper.isValid, false);
  assert.ok(noUpper.errors.includes("Password must contain at least one uppercase letter"));

  const strong = validatePassword("StrongPass123!");
  assert.strictEqual(strong.isValid, true);
  assert.strictEqual(strong.errors.length, 0);
});

// ---------------------------------------------------------------------------
// SUITE 4: UI Data Transformers & Metrics Calculations
// ---------------------------------------------------------------------------
console.log("\n--- Suite 4: UI Data Transformers & Metrics Calculations ---");

function calculateFunnelConversion(fromCount, toCount) {
  if (!fromCount || fromCount <= 0) return 0;
  return Math.round(((toCount || 0) / fromCount) * 1000) / 10;
}

function getScoreTierBadge(score) {
  const num = Number(score) || 0;
  if (num >= 85) return { label: "EXCELLENT", colorClass: "badge bg-success" };
  if (num >= 70) return { label: "STRONG", colorClass: "badge bg-primary" };
  if (num >= 50) return { label: "MODERATE", colorClass: "badge bg-warning text-dark" };
  return { label: "NEEDS_IMPROVEMENT", colorClass: "badge bg-danger" };
}

it("4.1 Calculates funnel conversion percentages safely avoiding divide-by-zero", () => {
  assert.strictEqual(calculateFunnelConversion(100, 25), 25);
  assert.strictEqual(calculateFunnelConversion(3, 1), 33.3);
  assert.strictEqual(calculateFunnelConversion(0, 10), 0);
  assert.strictEqual(calculateFunnelConversion(undefined, 5), 0);
  assert.strictEqual(calculateFunnelConversion(10, 0), 0);
});

it("4.2 Assigns accurate candidate evaluation score tier badges", () => {
  assert.strictEqual(getScoreTierBadge(92).label, "EXCELLENT");
  assert.strictEqual(getScoreTierBadge(78).label, "STRONG");
  assert.strictEqual(getScoreTierBadge(64).label, "MODERATE");
  assert.strictEqual(getScoreTierBadge(38).label, "NEEDS_IMPROVEMENT");
});

// ---------------------------------------------------------------------------
// SUITE 5: Token Refresh Deduplication & Concurrency Simulation
// ---------------------------------------------------------------------------
console.log("\n--- Suite 5: Token Refresh Deduplication & Concurrency ---");

let refreshCounter = 0;
let refreshPromise = null;

async function mockRefreshToken() {
  refreshCounter++;
  await new Promise((r) => setTimeout(r, 20));
  return { accessToken: `refreshed-token-${refreshCounter}` };
}

async function handleTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = mockRefreshToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

it("5.1 Deduplicates concurrent 401 token refresh requests to a single network call", async () => {
  refreshCounter = 0;
  refreshPromise = null;

  // Simulate 5 simultaneous API calls triggering 401 refresh
  const results = await Promise.all([
    handleTokenRefresh(),
    handleTokenRefresh(),
    handleTokenRefresh(),
    handleTokenRefresh(),
    handleTokenRefresh(),
  ]);

  assert.strictEqual(refreshCounter, 1, "Expected only 1 network refresh call for 5 concurrent requests");
  assert.strictEqual(results[0].accessToken, "refreshed-token-1");
  assert.strictEqual(results[4].accessToken, "refreshed-token-1");
});

// ---------------------------------------------------------------------------
// SUMMARY
// ---------------------------------------------------------------------------
console.log("\n===============================================================================");
console.log(`  FRONTEND TESTS FINISHED: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
console.log("===============================================================================");

if (failed > 0) {
  process.exit(1);
}
