const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
  createSkillSchema,
  updateSkillSchema,
} = require("../validators/skillValidator");
const {
  createSkillController,
  getSkillsController,
  getSkillByIdController,
  updateSkillController,
  deleteSkillController,
} = require("../controllers/skillController");

const router = express.Router();

/**
 * All skill endpoints require an authenticated user.
 * Read: available to any authenticated user (SUPER_ADMIN, COMPANY_ADMIN, RECRUITER, etc.).
 * Write (create, update, delete): restricted to SUPER_ADMIN.
 */
router.use(protect);

// GET /api/skills — List and search skills with pagination
router.get("/", getSkillsController);

// GET /api/skills/:skillId — Get skill details
router.get("/:skillId", getSkillByIdController);

// POST /api/skills — Create a skill (SUPER_ADMIN)
router.post(
  "/",
  authorize("SUPER_ADMIN"),
  validate(createSkillSchema),
  createSkillController
);

// PATCH /api/skills/:skillId — Update a skill (SUPER_ADMIN)
router.patch(
  "/:skillId",
  authorize("SUPER_ADMIN"),
  validate(updateSkillSchema),
  updateSkillController
);

// DELETE /api/skills/:skillId — Safely deactivate a skill (SUPER_ADMIN)
router.delete(
  "/:skillId",
  authorize("SUPER_ADMIN"),
  deleteSkillController
);

module.exports = router;
