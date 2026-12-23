const skillService = require("../services/skillService");
const { listSkillQuerySchema } = require("../validators/skillValidator");

/**
 * POST /api/skills
 * Create a new platform skill (SUPER_ADMIN only)
 */
const createSkillController = async (req, res, next) => {
  try {
    const skill = await skillService.createSkill({
      ...req.body,
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: "Skill created successfully",
      data: skill,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/skills
 * List and search skills with pagination
 */
const getSkillsController = async (req, res, next) => {
  try {
    const parsed = listSkillQuerySchema.safeParse(req.query);
    const query = parsed.success ? parsed.data : req.query;

    const result = await skillService.getSkills(query);

    res.status(200).json({
      success: true,
      data: result.skills,
      skills: result.skills,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/skills/:skillId
 * Retrieve single skill details
 */
const getSkillByIdController = async (req, res, next) => {
  try {
    const skill = await skillService.getSkillById(req.params.skillId);

    res.status(200).json({
      success: true,
      data: skill,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/skills/:skillId
 * Update a skill (SUPER_ADMIN only)
 */
const updateSkillController = async (req, res, next) => {
  try {
    const skill = await skillService.updateSkill(
      req.params.skillId,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Skill updated successfully",
      data: skill,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/skills/:skillId
 * Safely deactivate a skill (SUPER_ADMIN only)
 */
const deleteSkillController = async (req, res, next) => {
  try {
    const result = await skillService.deleteSkill(req.params.skillId);

    res.status(200).json({
      success: true,
      action: result.action,
      message: result.message,
      data: result.skill || null,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSkillController,
  getSkillsController,
  getSkillByIdController,
  updateSkillController,
  deleteSkillController,
};
