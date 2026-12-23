/**
 * Day 2 — Module D: Tenant Security Comprehensive Integration & Security Test Suite
 *
 * Verifies multi-tenant isolation, role boundaries, parameter tampering defense,
 * suspended company restrictions, and token validation.
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const http = require("http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Subscription = require("../src/models/Subscription");
const RefreshToken = require("../src/models/RefreshToken");
const { generateAccessToken, generateRefreshToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");
const { hashRefreshToken } = require("../src/utils/refreshToken");

let server;
let baseUrl;

const results = [];
function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon}: ${testName} ${details ? "(" + details + ")" : ""}`);
}

async function request(path, options = {}) {
  const url = `${baseUrl}${path}`;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  const res = await fetch(url, fetchOptions);
  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    // Non-JSON response
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

async function run() {
  console.log("\n=======================================================");
  console.log("     DAY 2 — MODULE D: TENANT SECURITY TEST SUITE      ");
  console.log("=======================================================\n");

  try {
    // 1. Connect MongoDB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for security testing.");

    // 2. Start HTTP server on ephemeral port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Security Test server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    const testPassword = "SecurePassword123!";
    const testPasswordHash = await hashPassword(testPassword);
    const ts = Date.now();

    // ---------------------------------------------------------
    // TEST FIXTURES: Companies & Users
    // ---------------------------------------------------------
    console.log("--- Setting up Multi-Tenant Test Fixtures ---");

    // Super Admin
    const superAdmin = await User.create({
      firstName: "Super",
      lastName: "Admin",
      email: `super.modd.${ts}@interviqo.com`,
      password: testPasswordHash,
      role: "SUPER_ADMIN",
      isActive: true,
      isEmailVerified: true,
    });
    const superAdminToken = generateAccessToken({
      userId: superAdmin._id.toString(),
      role: superAdmin.role,
    });

    // Company A (Active)
    const companyA = await Company.create({
      name: "Alpha Corp",
      email: `contact.alpha.${ts}@alphacorp.com`,
      status: "ACTIVE",
      createdBy: superAdmin._id,
    });

    // Company B (Active)
    const companyB = await Company.create({
      name: "Beta Logistics",
      email: `contact.beta.${ts}@betalogistics.com`,
      status: "ACTIVE",
      createdBy: superAdmin._id,
    });

    // Company C (Suspended)
    const companyC = await Company.create({
      name: "Gamma Holdings (Suspended)",
      email: `contact.gamma.${ts}@gamma.com`,
      status: "SUSPENDED",
      createdBy: superAdmin._id,
    });

    // Company D (Inactive)
    const companyD = await Company.create({
      name: "Delta Ventures (Inactive)",
      email: `contact.delta.${ts}@delta.com`,
      status: "INACTIVE",
      createdBy: superAdmin._id,
    });

    // Subscriptions for Company A & B
    const subA = await Subscription.create({
      companyId: companyA._id,
      plan: "PROFESSIONAL",
      status: "ACTIVE",
      price: 199,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      features: ["Alpha Feature 1", "Alpha Feature 2"],
    });
    await Company.findByIdAndUpdate(companyA._id, { subscriptionId: subA._id });

    const subB = await Subscription.create({
      companyId: companyB._id,
      plan: "ENTERPRISE",
      status: "ACTIVE",
      price: 499,
      billingCycle: "YEARLY",
      startDate: new Date(),
      features: ["Beta Feature 1", "Beta Feature 2"],
    });
    await Company.findByIdAndUpdate(companyB._id, { subscriptionId: subB._id });

    // Users
    // Admin for Company A
    const adminA = await User.create({
      firstName: "Alice",
      lastName: "AlphaAdmin",
      email: `alice.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminA = generateAccessToken({
      userId: adminA._id.toString(),
      role: adminA.role,
      companyId: companyA._id.toString(),
    });

    // Admin for Company B
    const adminB = await User.create({
      firstName: "Bob",
      lastName: "BetaAdmin",
      email: `bob.${ts}@betalogistics.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminB = generateAccessToken({
      userId: adminB._id.toString(),
      role: adminB.role,
      companyId: companyB._id.toString(),
    });

    // Admin for Company C (Suspended Company)
    const adminC = await User.create({
      firstName: "Gary",
      lastName: "GammaAdmin",
      email: `gary.${ts}@gamma.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyC._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminC = generateAccessToken({
      userId: adminC._id.toString(),
      role: adminC.role,
      companyId: companyC._id.toString(),
    });

    // Admin for Company D (Inactive Company)
    const adminD = await User.create({
      firstName: "Dan",
      lastName: "DeltaAdmin",
      email: `dan.${ts}@delta.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyD._id,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenAdminD = generateAccessToken({
      userId: adminD._id.toString(),
      role: adminD.role,
      companyId: companyD._id.toString(),
    });

    // Deactivated User Account (User.isActive === false) in Company A
    const inactiveUser = await User.create({
      firstName: "Inactive",
      lastName: "User",
      email: `inactive.${ts}@alphacorp.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: false,
      isEmailVerified: true,
    });
    const tokenInactiveUser = generateAccessToken({
      userId: inactiveUser._id.toString(),
      role: inactiveUser.role,
      companyId: companyA._id.toString(),
    });

    // Ordinary Candidate User (no company)
    const candidate = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `candidate.${ts}@gmail.com`,
      password: testPasswordHash,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    const tokenCandidate = generateAccessToken({
      userId: candidate._id.toString(),
      role: candidate.role,
    });

    // Orphan Company Admin (role is COMPANY_ADMIN but companyId is null)
    const orphanAdmin = await User.create({
      firstName: "Orphan",
      lastName: "Admin",
      email: `orphan.${ts}@nocompany.com`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: null,
      isActive: true,
      isEmailVerified: true,
    });
    const tokenOrphanAdmin = generateAccessToken({
      userId: orphanAdmin._id.toString(),
      role: orphanAdmin.role,
    });

    console.log("Test fixtures initialized successfully.\n");

    // ---------------------------------------------------------
    // SECTION 1: Token Authentication & Malformation Tests
    // ---------------------------------------------------------
    console.log("--- Section 1: Authentication & Token Security ---");

    // 1.1 Missing token
    const resNoToken = await request("/api/company-admin/company");
    record("1.1 Missing token returns 401 Unauthorized", resNoToken.status === 401);

    // 1.2 Invalid Bearer format (no Bearer keyword)
    const resBadFormat = await request("/api/company-admin/company", {
      headers: { Authorization: `Basic ${tokenAdminA}` },
    });
    record("1.2 Non-Bearer auth header returns 401", resBadFormat.status === 401);

    // 1.3 Empty Bearer token
    const resEmptyBearer = await request("/api/company-admin/company", {
      headers: { Authorization: "Bearer " },
    });
    record("1.3 Empty Bearer token returns 401", resEmptyBearer.status === 401);

    // 1.4 Forged / Corrupted JWT signature
    const corruptedToken = tokenAdminA.slice(0, -6) + "xxxxxx";
    const resForged = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${corruptedToken}` },
    });
    record("1.4 Forged/tampered JWT signature returns 401", resForged.status === 401);

    // 1.5 Expired JWT
    const expiredToken = jwt.sign(
      { userId: adminA._id.toString(), role: "COMPANY_ADMIN" },
      process.env.JWT_ACCESS_SECRET || "default_jwt_secret",
      { expiresIn: "0s" },
    );
    const resExpired = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    record("1.5 Expired JWT returns 401", resExpired.status === 401);

    // 1.6 Inactive user account (User.isActive === false)
    const resInactive = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenInactiveUser}` },
    });
    record(
      "1.6 Inactive user account is rejected with 403",
      resInactive.status === 403 && resInactive.data?.message?.includes("inactive"),
    );

    // 1.7 Inactive user cannot log in
    const resInactiveLogin = await request("/api/auth/login", {
      method: "POST",
      body: {
        email: inactiveUser.email,
        password: testPassword,
      },
    });
    record(
      "1.7 Inactive user login attempt is blocked with 403",
      resInactiveLogin.status === 403,
    );

    // ---------------------------------------------------------
    // SECTION 2: Role Authorization Boundaries
    // ---------------------------------------------------------
    console.log("\n--- Section 2: Role Authorization Boundaries ---");

    // 2.1 Candidate cannot access Super Admin endpoint
    const resCandToSA = await request("/api/super-admin/companies", {
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record("2.1 CANDIDATE blocked from /super-admin/companies with 403", resCandToSA.status === 403);

    // 2.2 Candidate cannot access Company Admin endpoint
    const resCandToCA = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenCandidate}` },
    });
    record("2.2 CANDIDATE blocked from /company-admin/company with 403", resCandToCA.status === 403);

    // 2.3 Company Admin cannot access Super Admin endpoints
    const resCAToSA = await request("/api/super-admin/companies", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record("2.3 COMPANY_ADMIN blocked from /super-admin/companies with 403", resCAToSA.status === 403);

    // 2.4 Super Admin cannot access Company Admin workspace endpoint (separation of duties)
    const resSAToCA = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    record(
      "2.4 SUPER_ADMIN blocked from /company-admin/company with 403 (strict separation of duties)",
      resSAToCA.status === 403,
    );

    // 2.5 User with COMPANY_ADMIN role but missing companyId is blocked
    const resOrphan = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenOrphanAdmin}` },
    });
    record(
      "2.5 COMPANY_ADMIN with no companyId is blocked with 403",
      resOrphan.status === 403 &&
        resOrphan.data?.message?.includes("belong to a company"),
    );

    // ---------------------------------------------------------
    // SECTION 3: Cross-Tenant Data Isolation (Company A vs Company B)
    // ---------------------------------------------------------
    console.log("\n--- Section 3: Cross-Tenant Data Isolation ---");

    // 3.1 Company Admin A views own company details
    const resAlphaOwn = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenAdminA}` },
    });
    record(
      "3.1 Admin A retrieves Company A details successfully",
      resAlphaOwn.status === 200 &&
        resAlphaOwn.data?.data?.company?._id?.toString() === companyA._id.toString() &&
        resAlphaOwn.data?.data?.company?.name === "Alpha Corp",
    );

    // 3.2 Cross-tenant query manipulation attempt:
    // Admin A passes ?companyId=<Company B ID> to /api/company-admin/company
    const resAlphaSpoofCompany = await request(
      `/api/company-admin/company?companyId=${companyB._id}`,
      {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      },
    );
    record(
      "3.2 Manipulated ?companyId in query is ignored; strictly returns Company A data",
      resAlphaSpoofCompany.status === 200 &&
        resAlphaSpoofCompany.data?.data?.company?._id?.toString() === companyA._id.toString() &&
        resAlphaSpoofCompany.data?.data?.company?.name !== "Beta Logistics",
    );

    // 3.3 Cross-tenant query manipulation attempt on admins listing:
    // Admin A passes ?companyId=<Company B ID> to /api/company-admin/admins
    const resAlphaSpoofAdmins = await request(
      `/api/company-admin/admins?companyId=${companyB._id}`,
      {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      },
    );
    const returnedAdminEmails = (resAlphaSpoofAdmins.data?.data?.admins || []).map(
      (a) => a.email,
    );
    record(
      "3.3 Manipulated ?companyId on /admins is ignored; returns only Company A admins",
      resAlphaSpoofAdmins.status === 200 &&
        returnedAdminEmails.includes(adminA.email) &&
        !returnedAdminEmails.includes(adminB.email),
    );

    // 3.4 Cross-tenant query manipulation on subscription:
    // Admin A passes ?companyId=<Company B ID> to /api/company-admin/subscription
    const resAlphaSpoofSub = await request(
      `/api/company-admin/subscription?companyId=${companyB._id}`,
      {
        headers: { Authorization: `Bearer ${tokenAdminA}` },
      },
    );
    record(
      "3.4 Manipulated ?companyId on /subscription returns Company A's PROFESSIONAL plan (not Beta's ENTERPRISE)",
      resAlphaSpoofSub.status === 200 &&
        resAlphaSpoofSub.data?.data?.subscription?.plan === "PROFESSIONAL" &&
        resAlphaSpoofSub.data?.data?.subscription?.plan !== "ENTERPRISE",
    );

    // 3.5 Cross-tenant nested resource access in Super Admin API:
    // Calling /api/super-admin/companies/:companyA/admins/:adminB
    // (adminB belongs to companyB, NOT companyA)
    const resCrossAdminNested = await request(
      `/api/super-admin/companies/${companyA._id}/admins/${adminB._id}`,
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    record(
      "3.5 Cross-company nested admin lookup returns 404 (prevents cross-tenant association)",
      resCrossAdminNested.status === 404,
    );

    // 3.6 Cross-tenant nested admin update in Super Admin API:
    // Attempting to update adminB under companyA
    const resCrossAdminUpdate = await request(
      `/api/super-admin/companies/${companyA._id}/admins/${adminB._id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: { firstName: "HackedName" },
      },
    );
    record(
      "3.6 Cross-company nested admin update returns 404 (prevents cross-tenant modification)",
      resCrossAdminUpdate.status === 404,
    );

    // Verify Bob's name was NOT modified in the database
    const bobInDb = await User.findById(adminB._id);
    record("3.7 Bob's record in DB remained unchanged (unaffected by cross-tenant attempt)", bobInDb.firstName === "Bob");

    // ---------------------------------------------------------
    // SECTION 4: Protected Ownership Fields & Privilege Escalation
    // ---------------------------------------------------------
    console.log("\n--- Section 4: Protected Field Tampering Defense ---");

    // 4.1 Attempt to change companyId on company update
    const resTamperCompany = await request(
      `/api/super-admin/companies/${companyA._id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          name: "Alpha Corp Updated",
          createdBy: candidate._id.toString(), // Protected field
          subscriptionId: subB._id.toString(), // Protected field
        },
      },
    );
    const companyAInDb = await Company.findById(companyA._id);
    record(
      "4.1 Protected fields (createdBy, subscriptionId) on Company PATCH are stripped",
      resTamperCompany.status === 200 &&
        companyAInDb.createdBy.toString() === superAdmin._id.toString() &&
        companyAInDb.subscriptionId.toString() === subA._id.toString(),
    );

    // 4.2 Attempt to escalate role via Company Admin PATCH
    const resEscalateRole = await request(
      `/api/super-admin/companies/${companyA._id}/admins/${adminA._id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          firstName: "AliceUpdated",
          role: "SUPER_ADMIN", // Privilege escalation attempt
          companyId: companyB._id.toString(), // Tenant hijacking attempt
        },
      },
    );
    const aliceInDb = await User.findById(adminA._id);
    record(
      "4.2 Privilege escalation fields (role, companyId) on Admin PATCH are stripped",
      resEscalateRole.status === 200 &&
        aliceInDb.role === "COMPANY_ADMIN" &&
        aliceInDb.companyId.toString() === companyA._id.toString() &&
        aliceInDb.firstName === "AliceUpdated",
    );

    // 4.3 Public registration cannot set role to SUPER_ADMIN or assign companyId
    const resRegisterTamper = await request("/api/auth/register", {
      method: "POST",
      body: {
        firstName: "Attacker",
        lastName: "User",
        email: `attacker.${ts}@evil.com`,
        password: testPassword,
        role: "SUPER_ADMIN", // Attempt role escalation
        companyId: companyA._id.toString(), // Attempt tenant injection
      },
    });
    const attackerInDb = await User.findOne({ email: `attacker.${ts}@evil.com` });
    record(
      "4.3 Public registration enforces CANDIDATE role and null companyId",
      resRegisterTamper.status === 201 &&
        attackerInDb.role === "CANDIDATE" &&
        attackerInDb.companyId === null,
    );

    // ---------------------------------------------------------
    // SECTION 5: Suspended & Inactive Company Access Restrictions
    // ---------------------------------------------------------
    console.log("\n--- Section 5: Suspended & Inactive Company Access ---");

    // 5.1 User belonging to SUSPENDED company cannot access company endpoints
    const resSuspendedAccess = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenAdminC}` },
    });
    record(
      "5.1 User of SUSPENDED company is blocked with 403 on protected routes",
      resSuspendedAccess.status === 403 &&
        resSuspendedAccess.data?.message?.includes("suspended"),
    );

    // 5.2 User belonging to SUSPENDED company cannot log in
    const resSuspendedLogin = await request("/api/auth/login", {
      method: "POST",
      body: {
        email: adminC.email,
        password: testPassword,
      },
    });
    record(
      "5.2 User of SUSPENDED company is blocked with 403 on login",
      resSuspendedLogin.status === 403 &&
        resSuspendedLogin.data?.message?.includes("suspended"),
    );

    // 5.3 User belonging to INACTIVE company is blocked
    const resInactiveCompAccess = await request("/api/company-admin/company", {
      headers: { Authorization: `Bearer ${tokenAdminD}` },
    });
    record(
      "5.3 User of INACTIVE company is blocked with 403 on protected routes",
      resInactiveCompAccess.status === 403 &&
        resInactiveCompAccess.data?.message?.includes("inactive"),
    );

    // 5.4 Suspending a company revokes active refresh tokens immediately
    // Generate and store a valid refresh token for adminA
    const rawRefToken = generateRefreshToken({
      userId: adminA._id.toString(),
      role: adminA.role,
      companyId: companyA._id.toString(),
    });
    const tokenHash = hashRefreshToken(rawRefToken);
    await RefreshToken.create({
      userId: adminA._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    // Super Admin suspends Company A
    const resSuspendA = await request(
      `/api/super-admin/companies/${companyA._id}/status`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: { status: "SUSPENDED" },
      },
    );
    record("5.4 Super Admin suspends Company A successfully", resSuspendA.status === 200);

    // Attempt to refresh token for adminA of newly suspended company
    const resRefreshBlocked = await request("/api/auth/refresh", {
      method: "POST",
      headers: { Cookie: `refreshToken=${rawRefToken}` },
      body: { refreshToken: rawRefToken },
    });
    record(
      "5.5 Refresh token for user of suspended company is rejected with 401/403",
      resRefreshBlocked.status === 401 || resRefreshBlocked.status === 403,
    );

    // Clean up test data
    console.log("\n--- Cleaning up test records ---");
    await Subscription.deleteMany({ companyId: { $in: [companyA._id, companyB._id] } });
    await RefreshToken.deleteMany({
      userId: {
        $in: [
          superAdmin._id,
          adminA._id,
          adminB._id,
          adminC._id,
          adminD._id,
          inactiveUser._id,
          candidate._id,
          orphanAdmin._id,
          attackerInDb?._id,
        ].filter(Boolean),
      },
    });
    await User.deleteMany({
      _id: {
        $in: [
          superAdmin._id,
          adminA._id,
          adminB._id,
          adminC._id,
          adminD._id,
          inactiveUser._id,
          candidate._id,
          orphanAdmin._id,
          attackerInDb?._id,
        ].filter(Boolean),
      },
    });
    await Company.deleteMany({
      _id: { $in: [companyA._id, companyB._id, companyC._id, companyD._id] },
    });
    console.log("Cleanup complete.");

    // Summary
    console.log("\n=======================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const totalCount = results.length;
    console.log(`SECURITY TEST SUMMARY: ${passedCount}/${totalCount} tests passed.`);
    console.log("=======================================================\n");

    if (passedCount === totalCount) {
      process.exit(0);
    } else {
      process.exit(1);
    }
  } catch (err) {
    console.error("Test execution threw error:", err);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
