const express = require("express");
const { protect } = require("../middleware/auth");
const authorize = require("../middleware/authorize");
const requireCompany = require("../middleware/requireCompany");

const router = express.Router();

router.get("/super-admin", protect, authorize("SUPER_ADMIN"), (req, res) => {
  res.status(200).json({
    success: true,
    message: "SUPER_ADMIN access granted",
    user: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

router.get(
  "/company-admin",
  protect,
  authorize("COMPANY_ADMIN"),
  requireCompany,
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "COMPANY_ADMIN access granted",
      user: {
        id: req.user._id,
        email: req.user.email,
        role: req.user.role,
        companyId: req.user.companyId,
      },
    });
  },
);

router.get("/recruiter", protect, authorize("RECRUITER"), requireCompany, (req, res) => {
  res.status(200).json({
    success: true,
    message: "RECRUITER access granted",
    user: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
      companyId: req.user.companyId,
    },
  });
});

router.get("/interviewer", protect, authorize("INTERVIEWER"), requireCompany, (req, res) => {
  res.status(200).json({
    success: true,
    message: "INTERVIEWER access granted",
    user: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
      companyId: req.user.companyId,
    },
  });
});

router.get("/candidate", protect, authorize("CANDIDATE"), (req, res) => {
  res.status(200).json({
    success: true,
    message: "CANDIDATE access granted",
    user: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

module.exports = router;
