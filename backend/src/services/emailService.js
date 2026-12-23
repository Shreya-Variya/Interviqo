const nodemailer = require("nodemailer");
const config = require("../config/env");

let transporter;

const createTransporter = async () => {
  if (transporter) return transporter;

  if (
    config.smtpHost &&
    config.smtpPort &&
    config.smtpUser &&
    config.smtpPass
  ) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
    });
  } else {
    // Fallback for development if no SMTP credentials are provided
    // Creates a temporary ethereal email account for testing
    console.warn(
      "⚠️ No SMTP configuration found. Using temporary Ethereal account for testing emails.",
    );
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }

  return transporter;
};

/**
 * Send an email using the configured transporter.
 */
const sendEmail = async (to, subject, text, html) => {
  try {
    const mailTransporter = await createTransporter();

    const mailOptions = {
      // from: `Interviqo <${config.smtpFrom}>`,
      from: "teamsuitehrms@gmail.com",
      replyTo: "teamsuitehrms@gmail.com",
      to,
      subject,
      text,
      html,
    };

    const info = await mailTransporter.sendMail(mailOptions);

    // Log ethereal URL if using test account
    if (info.messageId && !config.smtpHost) {
      console.log(`✉️  Preview Email: ${nodemailer.getTestMessageUrl(info)}`);
    }

    return info;
  } catch (error) {
    console.error("Error sending email:", error);
    throw new Error("Failed to send email");
  }
};

/**
 * Specifically send a password reset OTP.
 */
const sendPasswordResetOTP = async (email, otp) => {
  const subject = "Your Password Reset OTP - Interviqo";
  const text = `Your OTP for resetting your password is ${otp}. It will expire in 10 minutes.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 10px;">
      <h2 style="color: #635bff; text-align: center;">Interviqo</h2>
      <h3 style="color: #333;">Password Reset</h3>
      <p style="color: #555;">You requested to reset your password. Use the following 6-digit OTP to proceed:</p>
      <div style="text-align: center; margin: 20px 0;">
        <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #111;">${otp}</span>
      </div>
      <p style="color: #555;">This OTP is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
      <hr style="border: 0; border-top: 1px solid #eaeaea; margin: 20px 0;" />
      <p style="font-size: 12px; color: #888;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send an account setup invitation email to a new Company Admin.
 */
const sendAccountSetupEmail = async (email, firstName, companyName, setupToken) => {
  const setupUrl = `${config.corsOrigin}/setup-account?token=${setupToken}&email=${encodeURIComponent(email)}`;
  const subject = `Welcome to Interviqo — Set Up Your ${companyName} Admin Account`;
  const text = `Hello ${firstName},\n\nYou have been invited to manage ${companyName} on Interviqo as a Company Admin.\n\nPlease set up your password using the link below (valid for 24 hours):\n${setupUrl}\n\nIf you did not expect this invitation, please contact your administrator.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.5px;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Smart Technical Interview Platform</p>
      </div>
      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <h3 style="color: #111827; margin: 0 0 10px 0; font-size: 18px;">Welcome aboard, ${firstName}!</h3>
        <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0;">
          You have been designated as the <strong>Company Admin</strong> for <strong>${companyName}</strong> on the Interviqo platform.
        </p>
      </div>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
        To activate your account and start managing recruitment, team members, and interviews, please click the button below to choose your password:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${setupUrl}" style="background-color: #635bff; color: #ffffff; padding: 13px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
          Set Up Your Password →
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-bottom: 8px;">
        This invitation link is secure and valid for <strong>24 hours</strong>. For security, never forward this email.
      </p>
      <p style="color: #9ca3af; font-size: 12px; word-break: break-all; margin-top: 16px;">
        If the button above does not work, copy and paste this link into your browser:<br/>
        <a href="${setupUrl}" style="color: #635bff;">${setupUrl}</a>
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 28px 0 16px 0;" />
      <p style="font-size: 11px; color: #9ca3af; text-align: center; margin: 0;">
        If you were not expecting this invitation, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send an account setup invitation email to a new Recruiter.
 */
const sendRecruiterSetupEmail = async (email, firstName, companyName, setupToken) => {
  const setupUrl = `${config.corsOrigin}/setup-account?token=${setupToken}&email=${encodeURIComponent(email)}`;
  const subject = `Welcome to Interviqo — Set Up Your ${companyName} Recruiter Account`;
  const text = `Hello ${firstName},\n\nYou have been invited to join ${companyName} on Interviqo as a Recruiter.\n\nPlease set up your password using the link below (valid for 24 hours):\n${setupUrl}\n\nIf you did not expect this invitation, please contact your company administrator.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.5px;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Smart Technical Interview Platform</p>
      </div>
      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <h3 style="color: #111827; margin: 0 0 10px 0; font-size: 18px;">Welcome aboard, ${firstName}!</h3>
        <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0;">
          You have been invited to join <strong>${companyName}</strong> on Interviqo as a <strong>Recruiter</strong>.
        </p>
      </div>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
        To activate your account and start managing job openings, candidates, and interview schedules, please click the button below to set up your password:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${setupUrl}" style="background-color: #635bff; color: #ffffff; padding: 13px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
          Set Up Your Password →
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-bottom: 8px;">
        This invitation link is secure and valid for <strong>24 hours</strong>. For security, never forward this email.
      </p>
      <p style="color: #9ca3af; font-size: 12px; word-break: break-all; margin-top: 16px;">
        If the button above does not work, copy and paste this link into your browser:<br/>
        <a href="${setupUrl}" style="color: #635bff;">${setupUrl}</a>
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 28px 0 16px 0;" />
      <p style="font-size: 11px; color: #9ca3af; text-align: center; margin: 0;">
        If you were not expecting this invitation, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send an account setup invitation email to a new Interviewer.
 */
const sendInterviewerSetupEmail = async (email, firstName, companyName, setupToken) => {
  const setupUrl = `${config.corsOrigin}/setup-account?token=${setupToken}&email=${encodeURIComponent(email)}`;
  const subject = `Welcome to Interviqo — Set Up Your ${companyName} Interviewer Account`;
  const text = `Hello ${firstName},\n\nYou have been invited to join ${companyName} on Interviqo as an Interviewer.\n\nPlease set up your password using the link below (valid for 24 hours):\n${setupUrl}\n\nIf you did not expect this invitation, please contact your company administrator.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.5px;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Smart Technical Interview Platform</p>
      </div>
      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <h3 style="color: #111827; margin: 0 0 10px 0; font-size: 18px;">Welcome aboard, ${firstName}!</h3>
        <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0;">
          You have been invited to join <strong>${companyName}</strong> on Interviqo as an <strong>Interviewer</strong>.
        </p>
      </div>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
        To activate your account and start conducting technical rounds, evaluating candidates, and submitting scorecards, please click the button below to set up your password:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${setupUrl}" style="background-color: #635bff; color: #ffffff; padding: 13px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
          Set Up Your Password →
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-bottom: 8px;">
        This invitation link is secure and valid for <strong>24 hours</strong>. For security, never forward this email.
      </p>
      <p style="color: #9ca3af; font-size: 12px; word-break: break-all; margin-top: 16px;">
        If the button above does not work, copy and paste this link into your browser:<br/>
        <a href="${setupUrl}" style="color: #635bff;">${setupUrl}</a>
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 28px 0 16px 0;" />
      <p style="font-size: 11px; color: #9ca3af; text-align: center; margin: 0;">
        If you were not expecting this invitation, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send an account setup invitation email to a new Candidate.
 */
const sendCandidateSetupEmail = async (email, firstName, companyName, setupToken) => {
  const setupUrl = `${config.corsOrigin}/setup-account?token=${setupToken}&email=${encodeURIComponent(email)}`;
  const subject = `Welcome to Interviqo — Set Up Your ${companyName} Candidate Portal`;
  const text = `Hello ${firstName},\n\nYou have been invited by ${companyName} to set up your Candidate Portal on Interviqo.\n\nPlease set up your password using the link below (valid for 24 hours):\n${setupUrl}\n\nIf you did not expect this invitation, please contact the recruitment team.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.5px;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Smart Technical Interview Platform</p>
      </div>
      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <h3 style="color: #111827; margin: 0 0 10px 0; font-size: 18px;">Welcome, ${firstName}!</h3>
        <p style="color: #374151; font-size: 14px; line-height: 1.6; margin: 0;">
          You have been registered by <strong>${companyName}</strong> on the Interviqo platform.
        </p>
      </div>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
        To activate your candidate portal, view your scheduled interview rounds, and access technical assessments, please click the button below to set up your password:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${setupUrl}" style="background-color: #635bff; color: #ffffff; padding: 13px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
          Set Up Your Password →
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5; margin-bottom: 8px;">
        This invitation link is secure and valid for <strong>24 hours</strong>. For security, never forward this email.
      </p>
      <p style="color: #9ca3af; font-size: 12px; word-break: break-all; margin-top: 16px;">
        If the button above does not work, copy and paste this link into your browser:<br/>
        <a href="${setupUrl}" style="color: #635bff;">${setupUrl}</a>
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 28px 0 16px 0;" />
      <p style="font-size: 11px; color: #9ca3af; text-align: center; margin: 0;">
        If you were not expecting this invitation, you can safely ignore this email.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

const formatMeetingUrl = (link) => {
  if (!link) return null;
  if (link.startsWith("http://") || link.startsWith("https://")) {
    return link;
  }
  const base = process.env.CORS_ORIGIN || "http://localhost:5173";
  return `${base.replace(/\/+$/, "")}/${link.replace(/^\/+/, "")}`;
};

/**
 * Send an interview invitation / schedule notification email
 */
const sendInterviewScheduledEmail = async ({
  email,
  recipientName,
  isCandidate = true,
  companyName,
  jobTitle,
  interviewTitle,
  interviewType,
  scheduledAt,
  duration,
  timezone,
  meetingLink,
  location,
  instructions,
}) => {
  const resolvedMeetingLink = formatMeetingUrl(meetingLink);
  const formattedDate = new Date(scheduledAt).toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const subject = `Interview Scheduled: ${interviewTitle} | ${jobTitle} (${companyName})`;

  const text = `Hello ${recipientName},\n\nAn interview has been scheduled with ${companyName}.\n\nPosition: ${jobTitle}\nRound: ${interviewTitle}\nType: ${interviewType}\nDate & Time: ${formattedDate} (${timezone})\nDuration: ${duration} minutes\n${resolvedMeetingLink ? `Meeting Link: ${resolvedMeetingLink}\n` : ""}${location ? `Location: ${location}\n` : ""}${instructions ? `Instructions: ${instructions}\n` : ""}\n\nBest regards,\n${companyName} Hiring Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Technical Recruitment & Interview Desk</p>
      </div>
      <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
        <h3 style="color: #166534; margin: 0 0 8px 0; font-size: 18px;">Interview Scheduled</h3>
        <p style="color: #15803d; font-size: 14px; margin: 0;">
          ${isCandidate ? "Your interview has been scheduled with" : "You have been assigned to conduct an interview for"} <strong>${companyName}</strong>.
        </p>
      </div>

      <div style="background: #f9fafb; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #374151;">
          <tr>
            <td style="padding: 6px 0; font-weight: 600; width: 140px; color: #4b5563;">Position:</td>
            <td style="padding: 6px 0; font-weight: bold; color: #111827;">${jobTitle}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Round / Title:</td>
            <td style="padding: 6px 0; color: #111827;">${interviewTitle}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Format:</td>
            <td style="padding: 6px 0;">
              <span style="background: #e0e7ff; color: #3730a3; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">
                ${interviewType}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Date & Time:</td>
            <td style="padding: 6px 0; color: #111827;">${formattedDate} (${timezone})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Duration:</td>
            <td style="padding: 6px 0; color: #111827;">${duration} minutes</td>
          </tr>
          ${
            resolvedMeetingLink
              ? `<tr>
                  <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Meeting Link:</td>
                  <td style="padding: 6px 0;"><a href="${resolvedMeetingLink}" style="color: #635bff; font-weight: 600;">${resolvedMeetingLink}</a></td>
                </tr>`
              : ""
          }
          ${
            location
              ? `<tr>
                  <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Location:</td>
                  <td style="padding: 6px 0; color: #111827;">${location}</td>
                </tr>`
              : ""
          }
        </table>
      </div>

      ${
        instructions
          ? `<div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
              <strong style="color: #1e40af; font-size: 13px; display: block; margin-bottom: 4px;">Candidate Instructions:</strong>
              <p style="color: #1e3a8a; font-size: 13px; margin: 0; line-height: 1.5;">${instructions}</p>
            </div>`
          : ""
      }

      ${
        resolvedMeetingLink
          ? `<div style="text-align: center; margin: 24px 0;">
              <a href="${resolvedMeetingLink}" style="background-color: #635bff; color: #ffffff; padding: 12px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
                Join Interview Session →
              </a>
            </div>`
          : ""
      }

      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
        Sent via Interviqo on behalf of ${companyName}. Please ensure you test your audio, camera, and internet connection before the session.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send interview rescheduled notification to candidate or interviewer
 */
const sendInterviewRescheduledEmail = async ({
  email,
  recipientName = "Participant",
  isCandidate = true,
  companyName,
  jobTitle,
  interviewTitle,
  interviewType = "ONLINE",
  previousDate,
  newScheduledAt,
  duration,
  timezone = "Asia/Kolkata",
  meetingLink = null,
  location = null,
  rescheduleReason = "",
}) => {
  const resolvedMeetingLink = formatMeetingUrl(meetingLink);
  const subject = `[Rescheduled] Interview for ${jobTitle} - ${companyName}`;

  const formattedNew = new Date(newScheduledAt).toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const formattedOld = previousDate
    ? new Date(previousDate).toLocaleDateString("en-IN", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Previous scheduled time";

  const text = `Hello ${recipientName},\n\nThe interview "${interviewTitle}" for "${jobTitle}" at ${companyName} has been rescheduled.\n\nNew Schedule: ${formattedNew} (${timezone})\nDuration: ${duration} minutes\n${rescheduleReason ? `Reason: ${rescheduleReason}\n` : ""}${resolvedMeetingLink ? `Meeting Link: ${resolvedMeetingLink}\n` : ""}${location ? `Location: ${location}\n` : ""}\nBest regards,\n${companyName} Hiring Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px; background-color: #ffffff;">
      <h2 style="color: #635bff; margin-top: 0;">Interviqo</h2>
      <div style="background-color: #fef3c7; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px;">
        <span style="color: #b45309; font-weight: bold; font-size: 14px;">⚠️ Interview Rescheduled</span>
      </div>
      <p style="color: #374151; font-size: 15px;">Hello <strong>${recipientName}</strong>,</p>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">
        Please note that the interview session for <strong>${jobTitle}</strong> at <strong>${companyName}</strong> has been rescheduled to a new time.
      </p>

      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #374151;">
          <tr>
            <td style="padding: 6px 0; font-weight: 600; width: 140px; color: #4b5563;">Previous Time:</td>
            <td style="padding: 6px 0; color: #9ca3af; text-decoration: line-through;">${formattedOld}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">New Date & Time:</td>
            <td style="padding: 6px 0; font-weight: bold; color: #16a34a;">${formattedNew} (${timezone})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Format:</td>
            <td style="padding: 6px 0;"><span style="background: #e0e7ff; color: #3730a3; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">${interviewType}</span></td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Duration:</td>
            <td style="padding: 6px 0; color: #111827;">${duration} minutes</td>
          </tr>
          ${resolvedMeetingLink ? `<tr><td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Meeting Link:</td><td style="padding: 6px 0;"><a href="${resolvedMeetingLink}" style="color: #635bff; font-weight: 600;">${resolvedMeetingLink}</a></td></tr>` : ""}
          ${location ? `<tr><td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Location:</td><td style="padding: 6px 0; color: #111827;">${location}</td></tr>` : ""}
        </table>
      </div>

      ${rescheduleReason ? `
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
          <strong style="color: #1e40af; font-size: 13px; display: block; margin-bottom: 4px;">Reason for Rescheduling:</strong>
          <p style="color: #1e3a8a; font-size: 13px; margin: 0; line-height: 1.5;">${rescheduleReason}</p>
        </div>` : ""}

      ${resolvedMeetingLink ? `
        <div style="text-align: center; margin: 24px 0;">
          <a href="${resolvedMeetingLink}" style="background-color: #635bff; color: #ffffff; padding: 12px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
            Join Rescheduled Session →
          </a>
        </div>` : ""}

      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
        Sent via Interviqo on behalf of ${companyName}.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send interview cancellation notification to candidate or interviewer
 */
const sendInterviewCancelledEmail = async ({
  email,
  recipientName = "Participant",
  isCandidate = true,
  companyName,
  jobTitle,
  interviewTitle,
  scheduledAt,
  timezone = "Asia/Kolkata",
  cancellationReason = "",
}) => {
  const subject = `[Cancelled] Interview for ${jobTitle} - ${companyName}`;

  const formattedDate = scheduledAt
    ? new Date(scheduledAt).toLocaleDateString("en-IN", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Scheduled session";

  const text = `Hello ${recipientName},\n\nThe interview "${interviewTitle}" for "${jobTitle}" at ${companyName} originally scheduled for ${formattedDate} has been cancelled.\n\nReason: ${cancellationReason || "Cancelled by recruiter"}\n\nBest regards,\n${companyName} Hiring Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px; background-color: #ffffff;">
      <h2 style="color: #635bff; margin-top: 0;">Interviqo</h2>
      <div style="background-color: #fee2e2; border: 1px solid #fca5a5; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px;">
        <span style="color: #dc2626; font-weight: bold; font-size: 14px;">✕ Interview Cancelled</span>
      </div>
      <p style="color: #374151; font-size: 15px;">Hello <strong>${recipientName}</strong>,</p>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.5;">
        The following interview session for <strong>${jobTitle}</strong> at <strong>${companyName}</strong> has been cancelled:
      </p>

      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #374151;">
          <tr>
            <td style="padding: 6px 0; font-weight: 600; width: 140px; color: #4b5563;">Interview Round:</td>
            <td style="padding: 6px 0; font-weight: bold; color: #111827;">${interviewTitle}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Original Time:</td>
            <td style="padding: 6px 0; color: #dc2626; text-decoration: line-through;">${formattedDate} (${timezone})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Status:</td>
            <td style="padding: 6px 0;"><span style="background: #fee2e2; color: #991b1b; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">CANCELLED</span></td>
          </tr>
        </table>
      </div>

      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
        <strong style="color: #991b1b; font-size: 13px; display: block; margin-bottom: 4px;">Reason for Cancellation:</strong>
        <p style="color: #7f1d1d; font-size: 13px; margin: 0; line-height: 1.5;">${cancellationReason || "No specific reason provided."}</p>
      </div>

      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">
        ${isCandidate ? "The recruitment team will reach out to you if this interview is rescheduled or if there are any next steps in the recruitment pipeline." : "Your reserved time slot for this interview has been released."}
      </p>

      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
        Sent via Interviqo on behalf of ${companyName}.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send interview reminder notification to candidate or interviewer
 */
const sendInterviewReminderEmail = async ({
  email,
  recipientName = "Participant",
  isCandidate = true,
  companyName,
  jobTitle,
  interviewTitle,
  interviewType = "ONLINE",
  scheduledAt,
  duration,
  timezone = "Asia/Kolkata",
  meetingLink = null,
  location = null,
  instructions = "",
}) => {
  const resolvedMeetingLink = formatMeetingUrl(meetingLink);
  const subject = `[Reminder] Upcoming Interview: ${interviewTitle} | ${jobTitle} (${companyName})`;

  const formattedDate = new Date(scheduledAt).toLocaleString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const text = `Hello ${recipientName},\n\nThis is a friendly reminder for your upcoming interview session with ${companyName}.\n\nPosition: ${jobTitle}\nRound: ${interviewTitle}\nFormat: ${interviewType}\nDate & Time: ${formattedDate} (${timezone})\nDuration: ${duration} minutes\n${resolvedMeetingLink ? `Meeting Link: ${resolvedMeetingLink}\n` : ""}${location ? `Location: ${location}\n` : ""}${instructions ? `Instructions: ${instructions}\n` : ""}\nPlease ensure you are ready 5 minutes before the session starts.\n\nBest regards,\n${companyName} Hiring Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Technical Recruitment & Interview Desk</p>
      </div>

      <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px;">
        <span style="color: #1d4ed8; font-weight: bold; font-size: 15px;">⏰ Upcoming Interview Reminder</span>
        <p style="color: #1e40af; font-size: 13px; margin: 4px 0 0 0;">
          ${isCandidate ? "Your interview session is approaching soon. Please find your schedule details below:" : "You have an assigned interview session approaching soon:"}
        </p>
      </div>

      <p style="color: #374151; font-size: 15px;">Hello <strong>${recipientName}</strong>,</p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 18px; margin: 20px 0; border: 1px solid #e5e7eb;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #374151;">
          <tr>
            <td style="padding: 6px 0; font-weight: 600; width: 140px; color: #4b5563;">Position:</td>
            <td style="padding: 6px 0; font-weight: bold; color: #111827;">${jobTitle}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Round / Title:</td>
            <td style="padding: 6px 0; color: #111827;">${interviewTitle}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Format:</td>
            <td style="padding: 6px 0;">
              <span style="background: #e0e7ff; color: #3730a3; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">
                ${interviewType}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Date & Time:</td>
            <td style="padding: 6px 0; font-weight: bold; color: #16a34a;">${formattedDate} (${timezone})</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Duration:</td>
            <td style="padding: 6px 0; color: #111827;">${duration} minutes</td>
          </tr>
          ${
            resolvedMeetingLink
              ? `<tr>
                  <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Meeting Link:</td>
                  <td style="padding: 6px 0;"><a href="${resolvedMeetingLink}" style="color: #635bff; font-weight: 600;">${resolvedMeetingLink}</a></td>
                </tr>`
              : ""
          }
          ${
            location
              ? `<tr>
                  <td style="padding: 6px 0; font-weight: 600; color: #4b5563;">Location:</td>
                  <td style="padding: 6px 0; color: #111827;">${location}</td>
                </tr>`
              : ""
          }
        </table>
      </div>

      ${
        instructions
          ? `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
              <strong style="color: #334155; font-size: 13px; display: block; margin-bottom: 4px;">Important Instructions:</strong>
              <p style="color: #475569; font-size: 13px; margin: 0; line-height: 1.5;">${instructions}</p>
            </div>`
          : ""
      }

      ${
        resolvedMeetingLink
          ? `<div style="text-align: center; margin: 24px 0;">
              <a href="${resolvedMeetingLink}" style="background-color: #635bff; color: #ffffff; padding: 12px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
                Join Interview Now →
              </a>
            </div>`
          : ""
      }

      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
        Sent via Interviqo on behalf of ${companyName}.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send an application status update notification email to the candidate
 */
const sendApplicationStatusUpdateEmail = async ({
  email,
  candidateName,
  jobTitle,
  companyName,
  fromStatus,
  toStatus,
  rawToStatus,
  note = "",
  updatedAt = new Date(),
}) => {
  const formattedDate = new Date(updatedAt).toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const subject = `Application Status Update: ${jobTitle} at ${companyName} (${toStatus})`;

  const text = `Hello ${candidateName},\n\nYour application status for the position of "${jobTitle}" at ${companyName} has been updated.\n\nStatus Transition: ${fromStatus} → ${toStatus}\nDate & Time: ${formattedDate}\n${note ? `Note from Hiring Team: ${note}\n` : ""}\nYou can track the progress of your application anytime in your Interviqo Candidate Portal.\n\nBest regards,\n${companyName} Hiring Team (via Interviqo)`;

  // Dynamic styling based on new status
  let badgeBg = "#e0e7ff";
  let badgeColor = "#3730a3";
  let headerBg = "#f0fdf4";
  let headerBorder = "#bbf7d0";
  let headerColor = "#166534";

  if (rawToStatus === "REJECTED") {
    badgeBg = "#fee2e2";
    badgeColor = "#991b1b";
    headerBg = "#fef2f2";
    headerBorder = "#fecaca";
    headerColor = "#991b1b";
  } else if (rawToStatus === "SHORTLISTED" || rawToStatus === "INTERVIEW" || rawToStatus === "INTERVIEW_SCHEDULED") {
    badgeBg = "#dbeafe";
    badgeColor = "#1e40af";
    headerBg = "#eff6ff";
    headerBorder = "#bfdbfe";
    headerColor = "#1e40af";
  } else if (rawToStatus === "SELECTED" || rawToStatus === "OFFERED" || rawToStatus === "HIRED") {
    badgeBg = "#dcfce7";
    badgeColor = "#166534";
    headerBg = "#f0fdf4";
    headerBorder = "#bbf7d0";
    headerColor = "#166534";
  } else if (rawToStatus === "UNDER_REVIEW") {
    badgeBg = "#fef3c7";
    badgeColor = "#92400e";
    headerBg = "#fffbeb";
    headerBorder = "#fde68a";
    headerColor = "#92400e";
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 10px; background-color: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #635bff; margin: 0; font-size: 26px; font-weight: 700;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 14px; margin-top: 4px;">Recruitment & Candidate Portal</p>
      </div>

      <div style="background: ${headerBg}; border: 1px solid ${headerBorder}; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
        <h3 style="color: ${headerColor}; margin: 0 0 8px 0; font-size: 18px;">Application Status Updated</h3>
        <p style="color: #374151; font-size: 14px; margin: 0; line-height: 1.5;">
          Hello <strong>${candidateName}</strong>, your application status for <strong>${jobTitle}</strong> at <strong>${companyName}</strong> has been updated.
        </p>
      </div>

      <div style="background: #f9fafb; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #374151;">
          <tr>
            <td style="padding: 8px 0; font-weight: 600; width: 140px; color: #4b5563;">Position:</td>
            <td style="padding: 8px 0; font-weight: bold; color: #111827;">${jobTitle}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: 600; color: #4b5563;">Company:</td>
            <td style="padding: 8px 0; color: #111827;">${companyName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: 600; color: #4b5563;">Previous Stage:</td>
            <td style="padding: 8px 0; color: #6b7280;">
              <span style="background: #f3f4f6; color: #4b5563; padding: 3px 8px; border-radius: 4px; font-size: 12px; font-weight: 600;">
                ${fromStatus}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: 600; color: #4b5563;">Updated Status:</td>
            <td style="padding: 8px 0;">
              <span style="background: ${badgeBg}; color: ${badgeColor}; padding: 4px 10px; border-radius: 4px; font-size: 13px; font-weight: 700; display: inline-block;">
                ${toStatus}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: 600; color: #4b5563;">Updated On:</td>
            <td style="padding: 8px 0; color: #111827;">${formattedDate}</td>
          </tr>
        </table>
      </div>

      ${
        note
          ? `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
              <strong style="color: #334155; font-size: 13px; display: block; margin-bottom: 4px;">Note from Hiring Team:</strong>
              <p style="color: #475569; font-size: 13px; margin: 0; line-height: 1.5;">${note}</p>
            </div>`
          : ""
      }

      <div style="background: #fdf4ff; border: 1px solid #f5d0fe; border-radius: 8px; padding: 14px; margin-bottom: 20px; text-align: center;">
        <p style="color: #86198f; font-size: 13px; margin: 0;">
          Log in to your Interviqo Candidate Portal to view full application details and updates.
        </p>
      </div>

      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">
        Sent via Interviqo on behalf of ${companyName}.
      </p>
    </div>
  `;

  return sendEmail(email, subject, text, html);
};

/**
 * Send candidate application confirmation email
 */
const sendApplicationConfirmationEmail = async ({
  email,
  candidateName,
  jobTitle,
  companyName,
  appliedAt = new Date(),
}) => {
  const subject = `Application Received: ${jobTitle} at ${companyName}`;
  const text = `Hi ${candidateName}, your application for "${jobTitle}" at ${companyName} was successfully submitted on ${new Date(appliedAt).toLocaleDateString()}.`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800;">Interviqo</h2>
        <p style="color: #6b7280; font-size: 13px; margin: 4px 0 0 0;">Intelligent Hiring & Interview Management</p>
      </div>
      <h3 style="color: #111827; font-size: 18px; margin: 0 0 12px 0;">Application Received!</h3>
      <p style="color: #374151; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
        Hello <strong>${candidateName}</strong>,<br/>
        Your application for <strong>${jobTitle}</strong> at <strong>${companyName}</strong> has been successfully received by the hiring team.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Target Role: <strong style="color: #0f172a;">${jobTitle}</strong></div>
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Company: <strong style="color: #0f172a;">${companyName}</strong></div>
        <div style="font-size: 13px; color: #64748b;">Submitted: <strong style="color: #0f172a;">${new Date(appliedAt).toLocaleString()}</strong></div>
      </div>
      <p style="color: #4b5563; font-size: 13px; margin-bottom: 24px;">
        You can track your application review stage, interview schedules, and updates directly from your Interviqo Candidate Dashboard.
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">Sent via Interviqo on behalf of ${companyName}.</p>
    </div>
  `;
  return sendEmail(email, subject, text, html);
};

/**
 * Send new application notification email to recruiter / hiring team
 */
const sendApplicationReceivedRecruiterEmail = async ({
  email,
  recruiterName,
  candidateName,
  jobTitle,
  companyName,
}) => {
  const subject = `New Application: ${candidateName} applied for ${jobTitle}`;
  const text = `Hi ${recruiterName}, a new candidate ${candidateName} has applied for ${jobTitle} at ${companyName}.`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #6366f1; margin: 0; font-size: 26px; font-weight: 800;">Interviqo</h2>
      </div>
      <h3 style="color: #111827; font-size: 18px; margin: 0 0 12px 0;">New Application Submitted</h3>
      <p style="color: #374151; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
        Hello <strong>${recruiterName}</strong>,<br/>
        A new application has been submitted for <strong>${jobTitle}</strong>.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Candidate: <strong style="color: #0f172a;">${candidateName}</strong></div>
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Job Opening: <strong style="color: #0f172a;">${jobTitle}</strong></div>
        <div style="font-size: 13px; color: #64748b;">Company: <strong style="color: #0f172a;">${companyName}</strong></div>
      </div>
      <p style="color: #4b5563; font-size: 13px;">
        Log in to Interviqo to screen this candidate's resume and progress their status.
      </p>
      <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 24px 0 16px 0;" />
      <p style="font-size: 12px; color: #9ca3af; text-align: center; margin: 0;">Interviqo Hiring Suite</p>
    </div>
  `;
  return sendEmail(email, subject, text, html);
};

/**
 * Send interview evaluation submitted email to recruiter / admin
 */
const sendEvaluationSubmittedEmail = async ({
  email,
  recipientName,
  interviewerName,
  candidateName,
  jobTitle,
  overallRating,
  recommendation,
}) => {
  const subject = `Evaluation Submitted: ${candidateName} for ${jobTitle}`;
  const text = `Hi ${recipientName}, ${interviewerName} has submitted an evaluation for candidate ${candidateName} (${jobTitle}). Recommendation: ${recommendation}, Rating: ${overallRating}/5.`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #6366f1; margin: 0 0 16px 0; font-size: 24px; font-weight: 800; text-align: center;">Interviqo</h2>
      <h3 style="color: #111827; font-size: 18px; margin: 0 0 12px 0;">Interview Evaluation Completed</h3>
      <p style="color: #374151; font-size: 14px; margin-bottom: 16px;">
        Hello <strong>${recipientName}</strong>,<br/>
        <strong>${interviewerName}</strong> has submitted feedback for candidate <strong>${candidateName}</strong>.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Role: <strong style="color: #0f172a;">${jobTitle}</strong></div>
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Overall Score: <strong style="color: #0f172a;">${overallRating} / 5</strong></div>
        <div style="font-size: 13px; color: #64748b;">Recommendation: <strong style="color: #6366f1;">${recommendation}</strong></div>
      </div>
      <p style="color: #4b5563; font-size: 13px; margin: 0;">
        Full competency scorecards and notes are available in your Interviqo Recruitment Desk.
      </p>
    </div>
  `;
  return sendEmail(email, subject, text, html);
};

/**
 * Send pending evaluation reminder email to interviewer
 */
const sendEvaluationReminderEmail = async ({
  email,
  interviewerName,
  candidateName,
  jobTitle,
  interviewTitle,
}) => {
  const subject = `Pending Evaluation Reminder: ${candidateName} (${interviewTitle})`;
  const text = `Hi ${interviewerName}, please remember to submit your interview evaluation for ${candidateName} (${jobTitle}).`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #6366f1; margin: 0 0 16px 0; font-size: 24px; font-weight: 800; text-align: center;">Interviqo</h2>
      <h3 style="color: #111827; font-size: 18px; margin: 0 0 12px 0;">Feedback Required</h3>
      <p style="color: #374151; font-size: 14px; margin-bottom: 16px;">
        Hello <strong>${interviewerName}</strong>,<br/>
        The session <strong>${interviewTitle}</strong> with candidate <strong>${candidateName}</strong> for <strong>${jobTitle}</strong> has concluded.
      </p>
      <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
        <span style="color: #b45309; font-size: 13px; font-weight: 600;">Action Required:</span>
        <p style="color: #78350f; font-size: 13px; margin: 4px 0 0 0;">
          Please submit your evaluation and competency scorecards so the hiring team can make a timely decision.
        </p>
      </div>
    </div>
  `;
  return sendEmail(email, subject, text, html);
};

/**
 * Send company registration notification email to Super Admin
 */
const sendCompanyRegistrationEmail = async ({
  superAdminEmail,
  companyName,
  adminName,
  adminEmail,
  planName = "STANDARD",
}) => {
  const subject = `New Company Registered: ${companyName}`;
  const text = `New company "${companyName}" has registered on Interviqo. Admin: ${adminName} (${adminEmail}), Plan: ${planName}.`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #6366f1; margin: 0 0 16px 0; font-size: 24px; font-weight: 800; text-align: center;">Interviqo Super Admin</h2>
      <h3 style="color: #111827; font-size: 18px; margin: 0 0 12px 0;">New Company Registration</h3>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Company: <strong style="color: #0f172a;">${companyName}</strong></div>
        <div style="font-size: 13px; color: #64748b; margin-bottom: 4px;">Primary Admin: <strong style="color: #0f172a;">${adminName} (${adminEmail})</strong></div>
        <div style="font-size: 13px; color: #64748b;">Plan: <strong style="color: #0f172a;">${planName}</strong></div>
      </div>
    </div>
  `;
  return sendEmail(superAdminEmail, subject, text, html);
};

module.exports = {
  sendEmail,
  sendPasswordResetOTP,
  sendAccountSetupEmail,
  sendRecruiterSetupEmail,
  sendInterviewerSetupEmail,
  sendCandidateSetupEmail,
  sendInterviewScheduledEmail,
  sendInterviewRescheduledEmail,
  sendInterviewCancelledEmail,
  sendInterviewReminderEmail,
  sendApplicationStatusUpdateEmail,
  sendApplicationConfirmationEmail,
  sendApplicationReceivedRecruiterEmail,
  sendEvaluationSubmittedEmail,
  sendEvaluationReminderEmail,
  sendCompanyRegistrationEmail,
};
