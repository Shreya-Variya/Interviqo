const interviewRoomService = require("../services/interviewRoomService");

const getRoomAccessController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const data = await interviewRoomService.validateRoomAccess({
      interviewId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      message: "Room access verified successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const startSessionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const data = await interviewRoomService.startInterviewSession({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
    });

    res.status(200).json({
      success: true,
      message: "Interview session started successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const endSessionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const data = await interviewRoomService.endInterviewSession({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
    });

    res.status(200).json({
      success: true,
      message: "Interview session ended successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getSessionStatusController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const data = await interviewRoomService.getSessionStatus({
      interviewId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getInterviewMessagesController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { limit } = req.query;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const messages = await interviewRoomService.getInterviewMessages({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      limit,
    });

    res.status(200).json({
      success: true,
      data: {
        messages,
      },
    });
  } catch (error) {
    next(error);
  }
};

const saveChatMessageController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { message, clientMessageId } = req.body;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const savedMessage = await interviewRoomService.saveChatMessage({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      message,
      clientMessageId,
    });

    res.status(201).json({
      success: true,
      message: "Chat message sent successfully",
      data: {
        message: savedMessage,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getCodingSessionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;

    const sessionData = await interviewRoomService.getCodingSession({
      interviewId,
      userId,
      userRole,
      userCompanyId,
    });

    res.status(200).json({
      success: true,
      data: sessionData,
    });
  } catch (error) {
    next(error);
  }
};

const updateCodingSessionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { code, language, activeQuestionId, customInput } = req.body;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const updatedSession = await interviewRoomService.updateCodingSession({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      code,
      language,
      activeQuestionId,
      customInput,
    });

    res.status(200).json({
      success: true,
      message: "Coding workspace updated",
      data: {
        session: updatedSession,
      },
    });
  } catch (error) {
    next(error);
  }
};

const runCodeSessionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { code, language, customInput, runType } = req.body;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const executionResult = await interviewRoomService.runCodeSession({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      code,
      language,
      customInput,
      runType,
    });

    res.status(200).json({
      success: true,
      message: "Code executed successfully",
      data: executionResult,
    });
  } catch (error) {
    next(error);
  }
};

const saveCodeSnapshotController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { label } = req.body;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const session = await interviewRoomService.saveCodeSnapshot({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      label,
    });

    res.status(200).json({
      success: true,
      message: "Code snapshot saved successfully",
      data: {
        snapshots: session.snapshots,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getCodingQuestionsController = async (req, res, next) => {
  try {
    const questions = interviewRoomService.getAllQuestions();
    res.status(200).json({
      success: true,
      data: {
        questions,
      },
    });
  } catch (error) {
    next(error);
  }
};

const addCustomQuestionController = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const questionData = req.body;
    const userId = req.user._id || req.user.id;
    const userRole = req.user.role;
    const userCompanyId = req.user.companyId?._id || req.user.companyId;
    const userName = `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email;

    const result = await interviewRoomService.addCustomQuestion({
      interviewId,
      userId,
      userRole,
      userCompanyId,
      userName,
      questionData,
    });

    res.status(201).json({
      success: true,
      message: "Custom problem added successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRoomAccessController,
  startSessionController,
  endSessionController,
  getSessionStatusController,
  getInterviewMessagesController,
  saveChatMessageController,
  getCodingSessionController,
  updateCodingSessionController,
  runCodeSessionController,
  saveCodeSnapshotController,
  getCodingQuestionsController,
  addCustomQuestionController,
};
