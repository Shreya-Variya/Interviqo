/**
 * Day 2 — Module C: Subscription Management Comprehensive Integration Test Suite
 *
 * Runs full HTTP & Database integration tests against Interviqo backend.
 */

require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const http = require("http");
const mongoose = require("mongoose");
const { app } = require("../src/server");
const User = require("../src/models/User");
const Company = require("../src/models/Company");
const Subscription = require("../src/models/Subscription");
const { generateAccessToken } = require("../src/utils/token");
const { hashPassword } = require("../src/utils/password");
const {
  createOrUpdateSubscriptionSchema,
  updateSubscriptionStatusSchema,
  renewSubscriptionSchema,
} = require("../src/validators/subscriptionValidator");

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
    // If response is not JSON
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
  };
}

async function run() {
  console.log("\n=======================================================");
  console.log("   DAY 2 — MODULE C: SUBSCRIPTION INTEGRATION TESTS    ");
  console.log("=======================================================\n");

  try {
    // 1. Connect DB
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("MongoDB connected successfully for testing.");

    // 2. Start HTTP server on dynamic port
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`Test HTTP server listening on ${baseUrl}\n`);
        resolve();
      });
    });

    // ---------------------------------------------------------
    // SECTION 1: Schema & Validator Unit Checks
    // ---------------------------------------------------------
    console.log("--- Section 1: Validator & Business Rules Unit Tests ---");

    const validPayload = {
      plan: "STARTER",
      price: 49,
      billingCycle: "MONTHLY",
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      features: ["Feature A", "Feature B"],
    };

    const parseOk = createOrUpdateSubscriptionSchema.safeParse(validPayload);
    record("Validator accepts valid subscription payload", parseOk.success);

    const negPrice = createOrUpdateSubscriptionSchema.safeParse({
      ...validPayload,
      price: -10,
    });
    record("Validator rejects negative price (-10)", !negPrice.success);

    const invalidPlan = createOrUpdateSubscriptionSchema.safeParse({
      ...validPayload,
      plan: "DIAMOND",
    });
    record("Validator rejects unsupported plan (DIAMOND)", !invalidPlan.success);

    const invalidDates = createOrUpdateSubscriptionSchema.safeParse({
      ...validPayload,
      startDate: "2026-12-01",
      endDate: "2026-11-01",
    });
    record("Validator rejects endDate earlier than startDate", !invalidDates.success);

    const invalidStatus = updateSubscriptionStatusSchema.safeParse({
      status: "DELETED",
    });
    record("Validator rejects invalid status (DELETED)", !invalidStatus.success);

    const negRenewPrice = renewSubscriptionSchema.safeParse({
      price: -5,
    });
    record("Validator rejects negative renewal price", !negRenewPrice.success);

    // ---------------------------------------------------------
    // SECTION 2: Test Data Setup (Companies & Users)
    // ---------------------------------------------------------
    console.log("\n--- Section 2: Integration Environment Setup ---");

    const testPasswordHash = await hashPassword("TestAdminPassword123!");

    // Create Super Admin
    let superAdmin = await User.findOne({ email: "test.superadmin.modc@interviqo.com" });
    if (!superAdmin) {
      superAdmin = await User.create({
        firstName: "Super",
        lastName: "Admin",
        email: "test.superadmin.modc@interviqo.com",
        password: testPasswordHash,
        role: "SUPER_ADMIN",
        isActive: true,
        isEmailVerified: true,
      });
    }
    const superAdminToken = generateAccessToken({
      userId: superAdmin._id.toString(),
      role: superAdmin.role,
    });

    // Create Test Company 1
    const testEmail1 = `company.sub.${Date.now()}@test.io`;
    const company1 = await Company.create({
      name: "Acme Cloud Innovations",
      email: testEmail1,
      status: "ACTIVE",
      createdBy: superAdmin._id,
    });

    // Create Company Admin for Company 1
    const companyAdminUser = await User.create({
      firstName: "Alice",
      lastName: "Manager",
      email: `admin.${Date.now()}@acmecloud.io`,
      password: testPasswordHash,
      role: "COMPANY_ADMIN",
      companyId: company1._id,
      isActive: true,
      isEmailVerified: true,
    });
    const companyAdminToken = generateAccessToken({
      userId: companyAdminUser._id.toString(),
      role: companyAdminUser.role,
      companyId: company1._id.toString(),
    });

    // Create Candidate User (unauthorized for admin endpoints)
    const candidateUser = await User.create({
      firstName: "Charlie",
      lastName: "Candidate",
      email: `candidate.${Date.now()}@test.io`,
      password: testPasswordHash,
      role: "CANDIDATE",
      isActive: true,
      isEmailVerified: true,
    });
    const candidateToken = generateAccessToken({
      userId: candidateUser._id.toString(),
      role: candidateUser.role,
    });

    record("Test Super Admin, Company Admin, and Company seeded", !!(company1 && companyAdminUser));

    // ---------------------------------------------------------
    // SECTION 3: Super Admin Subscription APIs
    // ---------------------------------------------------------
    console.log("\n--- Section 3: Super Admin Subscription APIs ---");

    // 3.1 GET subscription when none exists
    const resGetEmpty = await request(
      `/api/super-admin/companies/${company1._id}/subscription`,
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    record(
      "GET /subscription on company without subscription returns 200 with null",
      resGetEmpty.status === 200 && resGetEmpty.data?.data?.subscription === null,
    );

    // 3.2 PUT /subscription: Create initial STARTER subscription
    const createSubRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          plan: "STARTER",
          price: 49,
          billingCycle: "MONTHLY",
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          status: "ACTIVE",
          features: ["25 Interviews / mo", "3 Recruiter Seats"],
          paymentId: "TXN-TEST-1001",
        },
      },
    );
    record(
      "PUT /subscription creates new subscription with plan STARTER",
      createSubRes.status === 200 &&
        createSubRes.data?.data?.subscription?.plan === "STARTER" &&
        createSubRes.data?.data?.subscription?.price === 49,
    );

    const createdSubId = createSubRes.data?.data?.subscription?._id;

    // 3.3 Verify database consistency: Company.subscriptionId === Subscription._id
    const updatedCompany = await Company.findById(company1._id);
    record(
      "Company.subscriptionId correctly references created Subscription document",
      updatedCompany.subscriptionId &&
        updatedCompany.subscriptionId.toString() === createdSubId.toString(),
    );

    // 3.4 Duplicate Prevention: Update existing subscription
    const updateSubRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          plan: "PROFESSIONAL",
          price: 199,
          billingCycle: "MONTHLY",
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          status: "ACTIVE",
          features: ["100 Interviews / mo", "10 Recruiter Seats", "AI Analytics"],
        },
      },
    );

    const totalSubDocs = await Subscription.countDocuments({ companyId: company1._id });
    record(
      "PUT /subscription updates in-place without duplicating documents (count === 1)",
      updateSubRes.status === 200 &&
        updateSubRes.data?.data?.subscription?.plan === "PROFESSIONAL" &&
        totalSubDocs === 1,
    );

    // 3.5 Negative Validation: Negative price rejected
    const badPriceRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          plan: "STARTER",
          price: -50,
          billingCycle: "MONTHLY",
          startDate: new Date().toISOString(),
        },
      },
    );
    record("PUT /subscription rejects negative price with 400", badPriceRes.status === 400);

    // 3.6 Negative Validation: End date before start date rejected
    const badDateRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription`,
      {
        method: "PUT",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          plan: "STARTER",
          price: 49,
          billingCycle: "MONTHLY",
          startDate: "2026-10-01",
          endDate: "2026-09-01",
        },
      },
    );
    record("PUT /subscription rejects endDate < startDate with 400", badDateRes.status === 400);

    // 3.7 PATCH /status: Change status to CANCELLED
    const patchStatusRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription/status`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          status: "CANCELLED",
          reason: "Customer requested temporary pause",
        },
      },
    );
    record(
      "PATCH /status successfully sets status to CANCELLED",
      patchStatusRes.status === 200 &&
        patchStatusRes.data?.data?.subscription?.status === "CANCELLED",
    );

    // 3.8 PATCH /status: Reject activating an expired subscription with past endDate
    await Subscription.findByIdAndUpdate(createdSubId, {
      endDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // 5 days ago
      status: "EXPIRED",
    });

    const reactivatePastRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription/status`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          status: "ACTIVE",
        },
      },
    );
    record(
      "PATCH /status rejects setting ACTIVE on expired end date without renewal (400)",
      reactivatePastRes.status === 400,
    );

    // 3.9 POST /renew: Renew/extend subscription
    const renewRes = await request(
      `/api/super-admin/companies/${company1._id}/subscription/renew`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: {
          extendDurationMonths: 3,
          billingCycle: "MONTHLY",
        },
      },
    );
    const renewedEnd = renewRes.data?.data?.subscription?.endDate;
    const isFuture = renewedEnd && new Date(renewedEnd) > new Date();
    record(
      "POST /renew extends subscription by 3 months and sets status to ACTIVE",
      renewRes.status === 200 &&
        renewRes.data?.data?.subscription?.status === "ACTIVE" &&
        isFuture,
    );

    // ---------------------------------------------------------
    // SECTION 4: Company Admin Read-Only Subscription API
    // ---------------------------------------------------------
    console.log("\n--- Section 4: Company Admin Read-Only API ---");

    // 4.1 Company Admin can view their own company's subscription
    const caSubRes = await request(`/api/company-admin/subscription`, {
      headers: { Authorization: `Bearer ${companyAdminToken}` },
    });
    record(
      "GET /api/company-admin/subscription returns subscription for authenticated company",
      caSubRes.status === 200 &&
        caSubRes.data?.data?.company?._id?.toString() === company1._id.toString() &&
        caSubRes.data?.data?.subscription?.plan === "PROFESSIONAL",
    );

    // 4.2 Candidate role cannot access Company Admin subscription endpoint
    const candSubRes = await request(`/api/company-admin/subscription`, {
      headers: { Authorization: `Bearer ${candidateToken}` },
    });
    record(
      "GET /api/company-admin/subscription blocks unauthorized role (CANDIDATE) with 403",
      candSubRes.status === 403,
    );

    // 4.3 Missing token rejected
    const unauthRes = await request(`/api/company-admin/subscription`);
    record(
      "GET /api/company-admin/subscription without token returns 401",
      unauthRes.status === 401,
    );

    // 4.4 Super Admin cannot call company admin endpoint (separation of roles)
    const saToCaRes = await request(`/api/company-admin/subscription`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    record(
      "GET /api/company-admin/subscription blocks SUPER_ADMIN with 403 (scoped to Company Admins)",
      saToCaRes.status === 403,
    );

    // 4.5 Nonexistent company ID returns 404
    const fakeCompanyId = new mongoose.Types.ObjectId();
    const fakeCompanyRes = await request(
      `/api/super-admin/companies/${fakeCompanyId}/subscription`,
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    record(
      "GET /super-admin/companies/:nonexistent/subscription returns 404",
      fakeCompanyRes.status === 404,
    );

    // 4.6 Invalid company ID format returns 400
    const invalidIdRes = await request(
      `/api/super-admin/companies/not-a-valid-id/subscription`,
      {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    record(
      "GET /super-admin/companies/:invalidId/subscription returns 400",
      invalidIdRes.status === 400,
    );

    // Cleanup test data
    console.log("\n--- Cleaning up test records ---");
    await Subscription.deleteMany({ companyId: company1._id });
    await Company.findByIdAndDelete(company1._id);
    await User.deleteMany({
      _id: { $in: [companyAdminUser._id, candidateUser._id] },
    });
    console.log("Cleanup complete.");

    // Summary
    console.log("\n=======================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const totalCount = results.length;
    console.log(`TEST SUMMARY: ${passedCount}/${totalCount} tests passed.`);
    console.log("=======================================================\n");

    if (passedCount === totalCount) {
      process.exit(0);
    } else {
      process.exit(1);
    }
  } catch (error) {
    console.error("Test execution threw error:", error);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

run();
