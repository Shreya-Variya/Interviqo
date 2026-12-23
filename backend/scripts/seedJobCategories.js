const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const JobCategory = require("../src/models/JobCategory");
const User = require("../src/models/User");

const INITIAL_CATEGORIES = [
  {
    name: "Software Engineering",
    description: "Frontend, backend, full stack, mobile, and distributed systems engineering.",
    isSystem: true,
  },
  {
    name: "Product Management",
    description: "Product strategy, technical product management, roadmap execution, and product ownership.",
    isSystem: true,
  },
  {
    name: "UI/UX Design",
    description: "User experience research, interaction design, UI architecture, and visual design.",
    isSystem: true,
  },
  {
    name: "Data Science & AI",
    description: "Machine learning, artificial intelligence, data analytics, and deep learning.",
    isSystem: true,
  },
  {
    name: "Quality Assurance & Testing",
    description: "Automated testing, QA engineering, SDET, and performance testing.",
    isSystem: true,
  },
  {
    name: "DevOps & Cloud Infrastructure",
    description: "Cloud computing, SRE, DevOps, CI/CD pipelines, and infrastructure management.",
    isSystem: true,
  },
  {
    name: "Human Resources & Recruiting",
    description: "Talent acquisition, technical recruiting, people operations, and HR management.",
    isSystem: true,
  },
  {
    name: "Marketing & Growth",
    description: "Digital marketing, content strategy, brand management, and growth marketing.",
    isSystem: true,
  },
  {
    name: "Sales & Business Development",
    description: "Enterprise sales, client relations, business development, and account management.",
    isSystem: true,
  },
  {
    name: "Customer Success & Support",
    description: "Customer relationship management, client onboarding, and technical support.",
    isSystem: true,
  },
];

async function seedCategories() {
  try {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/interviqo");
    console.log("Connected to MongoDB for Job Category seeding.");

    const superAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    const superAdminId = superAdmin ? superAdmin._id : null;

    let insertedCount = 0;
    let existingCount = 0;

    for (const catData of INITIAL_CATEGORIES) {
      const existing = await JobCategory.findOne({
        name: { $regex: new RegExp(`^${catData.name.trim()}$`, "i") },
      });

      if (!existing) {
        const cat = new JobCategory({
          name: catData.name,
          description: catData.description,
          isActive: true,
          isSystem: true,
          createdBy: superAdminId,
        });
        await cat.save();
        insertedCount++;
        console.log(`+ Inserted category: "${cat.name}" (ID: ${cat._id})`);
      } else {
        existingCount++;
        console.log(`= Existing category: "${existing.name}" (ID: ${existing._id})`);
      }
    }

    console.log(`\nJob Category Seeding Summary: ${insertedCount} inserted, ${existingCount} already existed.`);
    const total = await JobCategory.countDocuments();
    console.log(`Total Job Categories in Database: ${total}`);
  } catch (err) {
    console.error("Error seeding job categories:", err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log("Mongoose disconnected.");
  }
}

seedCategories();
