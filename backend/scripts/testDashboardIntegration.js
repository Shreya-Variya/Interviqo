/**
 * Day 2 — Module E: Dashboard Integration Comprehensive Integration Test Suite
 *
 * Verifies:
 * 1. Super Admin Dashboard Overview API:
 *    - Real-time statistics aggregation: company counts by status, subscription summary, MRR, plan distributions, admin metrics, recent companies
 *    - RBAC enforcement (only SUPER_ADMIN allowed; COMPANY_ADMIN rejected with 403)
 * 2. Company Admin Dashboard Overview API:
 *    - Authenticated tenant scoping (req.user.companyId)
 *    - Correct company information, read-only subscription details, days remaining calculation
 *    - Tenant isolation: only this company's admins returned, no data leakage
 *    - Auto-expiration detection when subscription endDate is in the past
 *    - Suspended company isolation (COMPANY_ADMIN of suspended company blocked with 403)
 * 3. Company Admin Profile Update (PATCH /api/company-admin/company):
 *    - Successfully updates permitted fields: name, phone, website, industry, companySize, description, address, logo
 *    - Strict protected field stripping: attempts to change email, status, subscriptionId, createdBy are blocked / ignored
 *    - Suspended company update rejection (403)
 *    - Validation rejection when no editable fields provided (400)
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

let server;
let baseUrl;

const results = [];
function record(testName, passed, details = "") {
  results.push({ testName, passed, details });
  const icon = passed ? "✅ PASS" : "❌ FAIL";
  console.log(`${icon}: ${testName} ${details ? "(" + details + ")" : ""}`);
}

function makeToken(user) {
  return generateAccessToken({
    userId: user._id.toString(),
    role: user.role,
    companyId: user.companyId ? user.companyId.toString() : null,
  });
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
  console.log("   DAY 2 — MODULE E: DASHBOARD INTEGRATION TEST SUITE  ");
  console.log("=======================================================\n");

  try {
    const mongoUri =
      process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/interviqo";
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        console.log(`[Test Server] Running on ${baseUrl}\n`);
        resolve();
      });
    });

    const timestamp = Date.now();
    const passwordHash = await hashPassword("SecurePass123!");

    // Clean up test data prefix
    const testPrefix = `test_dash_${timestamp}`;

    // 1. Create Super Admin
    const superAdmin = await User.create({
      firstName: "Super",
      lastName: "Admin",
      email: `${testPrefix}_superadmin@interviqo.com`,
      password: passwordHash,
      role: "SUPER_ADMIN",
      isActive: true,
      isEmailVerified: true,
    });
    const superAdminToken = makeToken(superAdmin);

    // 2. Create Active Company A with PROFESSIONAL Subscription
    const companyA = await Company.create({
      name: `Company A ${timestamp}`,
      email: `${testPrefix}_comp_a@example.com`,
      phone: "+1 555-0100",
      website: "https://companya.io",
      industry: "Software",
      companySize: "51-200",
      description: "Company A description",
      address: "100 Tech Way, Suite 400",
      status: "ACTIVE",
      createdBy: superAdmin._id,
    });

    const subA = await Subscription.create({
      companyId: companyA._id,
      plan: "PROFESSIONAL",
      status: "ACTIVE",
      price: 199,
      billingCycle: "MONTHLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      features: ["AI Evaluation", "Custom Branding", "10 Seats"],
      createdBy: superAdmin._id,
    });
    companyA.subscriptionId = subA._id;
    await companyA.save();

    // 3. Create Company Admin for Company A
    const adminA1 = await User.create({
      firstName: "Alice",
      lastName: "Admin",
      email: `${testPrefix}_alice@companya.io`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: true,
      isEmailVerified: true,
    });
    const adminA1Token = makeToken(adminA1);

    const adminA2 = await User.create({
      firstName: "Alex",
      lastName: "CoAdmin",
      email: `${testPrefix}_alex@companya.io`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyA._id,
      isActive: false, // Pending setup
      isEmailVerified: false,
    });

    // 4. Create Company B with ENTERPRISE Subscription (Yearly, price 4990)
    const companyB = await Company.create({
      name: `Company B ${timestamp}`,
      email: `${testPrefix}_comp_b@example.com`,
      phone: "+1 555-0200",
      website: "https://companyb.io",
      industry: "Healthcare",
      companySize: "501-1000",
      status: "ACTIVE",
      createdBy: superAdmin._id,
    });

    const subB = await Subscription.create({
      companyId: companyB._id,
      plan: "ENTERPRISE",
      status: "ACTIVE",
      price: 4990,
      billingCycle: "YEARLY",
      startDate: new Date(),
      endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      features: ["Unlimited Interviews", "Dedicated Support"],
      createdBy: superAdmin._id,
    });
    companyB.subscriptionId = subB._id;
    await companyB.save();

    const adminB = await User.create({
      firstName: "Bob",
      lastName: "Admin",
      email: `${testPrefix}_bob@companyb.io`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyB._id,
      isActive: true,
      isEmailVerified: true,
    });
    const adminBToken = makeToken(adminB);

    // 5. Create Company C: SUSPENDED Company
    const companyC = await Company.create({
      name: `Company C Suspended ${timestamp}`,
      email: `${testPrefix}_comp_c@example.com`,
      status: "SUSPENDED",
      createdBy: superAdmin._id,
    });

    const adminC = await User.create({
      firstName: "Charlie",
      lastName: "Suspended",
      email: `${testPrefix}_charlie@companyc.io`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyC._id,
      isActive: true,
      isEmailVerified: true,
    });
    const adminCToken = makeToken(adminC);

    // 6. Create Company D: PENDING Company with expired subscription
    const companyD = await Company.create({
      name: `Company D Expired ${timestamp}`,
      email: `${testPrefix}_comp_d@example.com`,
      status: "PENDING",
      createdBy: superAdmin._id,
    });

    const subD = await Subscription.create({
      companyId: companyD._id,
      plan: "STARTER",
      status: "ACTIVE", // Was active but endDate in the past
      price: 49,
      billingCycle: "MONTHLY",
      startDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // 5 days ago
      features: ["Basic Interviews"],
      createdBy: superAdmin._id,
    });
    companyD.subscriptionId = subD._id;
    await companyD.save();

    const adminD = await User.create({
      firstName: "David",
      lastName: "Expired",
      email: `${testPrefix}_david@companyd.io`,
      password: passwordHash,
      role: "COMPANY_ADMIN",
      companyId: companyD._id,
      isActive: true,
      isEmailVerified: true,
    });
    const adminDToken = makeToken(adminD);

    console.log("--- 1. SUPER ADMIN DASHBOARD OVERVIEW TESTS ---\n");

    // Test 1.1: Super Admin can fetch overview
    const res1_1 = await request("/api/super-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    record(
      "Super Admin GET /api/super-admin/dashboard/overview returns 200",
      res1_1.status === 200 && res1_1.data?.success === true,
      `Status: ${res1_1.status}`,
    );

    // Test 1.2: Check overview structure
    const data1 = res1_1.data?.data;
    const hasCompanyStats =
      data1?.companies?.total >= 4 &&
      data1?.companies?.active >= 2 &&
      data1?.companies?.suspended >= 1 &&
      data1?.companies?.pending >= 1;
    record(
      "Overview contains accurate company counts by status",
      hasCompanyStats,
      `Total: ${data1?.companies?.total}, Active: ${data1?.companies?.active}, Suspended: ${data1?.companies?.suspended}`,
    );

    // Test 1.3: Check subscription metrics and MRR calculation
    // Monthly subA: 199. Yearly subB: 4990 / 12 = 416. MRR contains subA + subB
    const hasSubStats =
      data1?.subscriptions?.total >= 3 &&
      data1?.subscriptions?.mrr > 0 &&
      data1?.subscriptions?.plans?.PROFESSIONAL >= 1 &&
      data1?.subscriptions?.plans?.ENTERPRISE >= 1;
    record(
      "Overview calculates MRR and plan distribution accurately",
      hasSubStats,
      `MRR: $${data1?.subscriptions?.mrr}, Plans: ${JSON.stringify(data1?.subscriptions?.plans)}`,
    );

    // Test 1.4: Check admin metrics
    const hasAdminStats =
      data1?.admins?.total >= 5 &&
      data1?.admins?.active >= 4 &&
      data1?.admins?.pendingSetup >= 1;
    record(
      "Overview aggregates company admin counts and pending setups",
      hasAdminStats,
      `Total: ${data1?.admins?.total}, Active: ${data1?.admins?.active}, Pending: ${data1?.admins?.pendingSetup}`,
    );

    // Test 1.5: Unauthenticated access rejected
    const res1_5 = await request("/api/super-admin/dashboard/overview");
    record(
      "Unauthenticated request to Super Admin dashboard is rejected (401)",
      res1_5.status === 401,
      `Status: ${res1_5.status}`,
    );

    // Test 1.6: Company Admin cannot access Super Admin dashboard
    const res1_6 = await request("/api/super-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${adminA1Token}` },
    });
    record(
      "Company Admin cannot access Super Admin dashboard (403)",
      res1_6.status === 403,
      `Status: ${res1_6.status}`,
    );

    console.log("\n--- 2. COMPANY ADMIN DASHBOARD OVERVIEW TESTS ---\n");

    // Test 2.1: Company Admin A1 fetches their dashboard overview
    const res2_1 = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${adminA1Token}` },
    });
    record(
      "Company Admin A1 fetches own dashboard overview returns 200",
      res2_1.status === 200 && res2_1.data?.success === true,
      `Status: ${res2_1.status}`,
    );

    // Test 2.2: Company A data is correctly scoped
    const compAData = res2_1.data?.data;
    const isCompanyACorrect =
      compAData?.company?._id?.toString() === companyA._id.toString() &&
      compAData?.company?.name === companyA.name &&
      compAData?.subscription?.plan === "PROFESSIONAL" &&
      compAData?.stats?.daysRemaining > 0 &&
      compAData?.stats?.companyStatus === "ACTIVE";
    record(
      "Company Admin A dashboard returns matching company & subscription details",
      isCompanyACorrect,
      `Company: ${compAData?.company?.name}, Plan: ${compAData?.subscription?.plan}, Days: ${compAData?.stats?.daysRemaining}`,
    );

    // Test 2.3: Tenant Data Isolation: Company A admin list only contains Company A admins
    const adminsA = compAData?.admins || [];
    const onlyCompanyAAdmins =
      adminsA.length === 2 &&
      adminsA.every((adm) => adm.email.includes("companya.io"));
    record(
      "Company Admin overview strictly scopes admins list to own tenant (no leak)",
      onlyCompanyAAdmins,
      `Count: ${adminsA.length}, Emails: ${adminsA.map((a) => a.email).join(", ")}`,
    );

    // Test 2.4: Auto-expiration on dashboard overview load
    // Company D had an active subscription whose endDate was in the past
    // Calling overview should auto-expire it to EXPIRED
    const res2_4 = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${adminDToken}` },
    });
    const compDData = res2_4.data?.data;
    const autoExpired =
      compDData?.subscription?.status === "EXPIRED" &&
      compDData?.stats?.subscriptionStatus === "EXPIRED";
    record(
      "Dashboard overview automatically expires past-due active subscription",
      autoExpired,
      `Status: ${compDData?.subscription?.status}`,
    );

    // Test 2.5: Super Admin cannot call /company-admin/dashboard/overview (Role boundary)
    const res2_5 = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    record(
      "Super Admin cannot access /company-admin/dashboard/overview (403)",
      res2_5.status === 403,
      `Status: ${res2_5.status}`,
    );

    // Test 2.6: Suspended company admin cannot access dashboard
    const res2_6 = await request("/api/company-admin/dashboard/overview", {
      headers: { Authorization: `Bearer ${adminCToken}` },
    });
    record(
      "Suspended Company Admin is blocked from accessing dashboard (403)",
      res2_6.status === 403,
      `Status: ${res2_6.status}`,
    );

    console.log("\n--- 3. COMPANY ADMIN PROFILE UPDATE & SECURITY TESTS ---\n");

    // Test 3.1: Company Admin updates permitted fields
    const updatePayload1 = {
      name: `Updated Company A Name ${timestamp}`,
      phone: "+1 555-9999",
      website: "https://newsite.companya.io",
      industry: "Artificial Intelligence",
      companySize: "201-500",
      description: "Updated mission and vision",
      address: "200 New Innovation Boulevard",
      logo: "https://newsite.companya.io/logo.png",
    };

    const res3_1 = await request("/api/company-admin/company", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminA1Token}` },
      body: updatePayload1,
    });
    const updatedComp = res3_1.data?.data?.company;
    const isProfileUpdated =
      res3_1.status === 200 &&
      updatedComp?.name === updatePayload1.name &&
      updatedComp?.phone === updatePayload1.phone &&
      updatedComp?.website === updatePayload1.website &&
      updatedComp?.industry === updatePayload1.industry &&
      updatedComp?.companySize === updatePayload1.companySize &&
      updatedComp?.description === updatePayload1.description &&
      updatedComp?.address === updatePayload1.address &&
      updatedComp?.logo === updatePayload1.logo;
    record(
      "Company Admin updates permitted company profile fields successfully",
      isProfileUpdated,
      `Name: ${updatedComp?.name}, Industry: ${updatedComp?.industry}`,
    );

    // Test 3.2: Tampering defense: Stripping protected fields (status, subscriptionId, email, createdBy)
    const originalEmail = companyA.email;
    const originalStatus = companyA.status;
    const originalSubId = companyA.subscriptionId.toString();
    const fakeId = new mongoose.Types.ObjectId();

    const tamperingPayload = {
      name: "Still Permitted Name",
      email: "hacked_email@attacker.com",
      status: "SUSPENDED",
      subscriptionId: fakeId,
      createdBy: fakeId,
      role: "SUPER_ADMIN",
    };

    const res3_2 = await request("/api/company-admin/company", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminA1Token}` },
      body: tamperingPayload,
    });

    const refreshedCompA = await Company.findById(companyA._id);
    const protectedFieldsPreserved =
      refreshedCompA.email === originalEmail &&
      refreshedCompA.status === originalStatus &&
      refreshedCompA.subscriptionId.toString() === originalSubId &&
      refreshedCompA.createdBy.toString() === superAdmin._id.toString();
    record(
      "Tampered protected fields (email, status, subscriptionId, createdBy) are strictly stripped",
      protectedFieldsPreserved,
      `Email: ${refreshedCompA.email}, Status: ${refreshedCompA.status}, SubId: ${refreshedCompA.subscriptionId}`,
    );

    // Test 3.3: Attempting update on a SUSPENDED company is blocked
    const res3_3 = await request("/api/company-admin/company", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminCToken}` },
      body: { name: "Should Fail Name" },
    });
    record(
      "Profile update on a SUSPENDED company is rejected (403)",
      res3_3.status === 403,
      `Status: ${res3_3.status}`,
    );

    // Test 3.4: Attempting update with no valid editable fields returns 400
    const res3_4 = await request("/api/company-admin/company", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminA1Token}` },
      body: { status: "ACTIVE", email: "ignored@test.com" }, // Only protected fields, zero editable
    });
    record(
      "Profile update with no valid editable fields returns 400 Bad Request",
      res3_4.status === 400,
      `Status: ${res3_4.status}`,
    );

    // Test 3.5: Clean up test documents
    console.log("\n--- CLEANUP ---");
    await User.deleteMany({ email: { $regex: testPrefix } });
    await Subscription.deleteMany({
      companyId: {
        $in: [companyA._id, companyB._id, companyC._id, companyD._id],
      },
    });
    await Company.deleteMany({
      _id: { $in: [companyA._id, companyB._id, companyC._id, companyD._id] },
    });
    console.log("Test documents cleaned up.\n");

    const failed = results.filter((r) => !r.passed);
    console.log("=======================================================");
    console.log(
      `SUMMARY: ${results.length} tests run | ${results.length - failed.length} passed | ${failed.length} failed`,
    );
    console.log("=======================================================\n");

    if (failed.length > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error("Test execution failed with error:", error);
    process.exit(1);
  } finally {
    if (server) {
      server.close();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

run();
