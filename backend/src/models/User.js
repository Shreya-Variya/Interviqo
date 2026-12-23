const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, "firstName is required"],
      trim: true,
    },

    lastName: {
      type: String,
      required: [true, "lastName is required"],
      trim: true,
    },

    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
    },

    role: {
      type: String,
      enum: [
        "SUPER_ADMIN",
        "COMPANY_ADMIN",
        "RECRUITER",
        "INTERVIEWER",
        "CANDIDATE",
      ],
      default: "CANDIDATE",
      required: [true, "role is required"],
    },

    email: {
      type: String,
      required: [true, "email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: [true, "password is required"],
      select: false,
    },

    phone: {
      type: String,
      trim: true,
      default: null,
    },

    location: {
      type: String,
      trim: true,
      default: null,
    },

    headline: {
      type: String,
      trim: true,
      default: null,
    },

    summary: {
      type: String,
      trim: true,
      default: null,
    },

    skills: [
      {
        type: String,
        trim: true,
      },
    ],

    experience: [
      {
        title: {
          type: String,
          trim: true,
          required: true,
        },
        company: {
          type: String,
          trim: true,
          required: true,
        },
        location: {
          type: String,
          trim: true,
          default: "",
        },
        startDate: {
          type: Date,
          default: null,
        },
        endDate: {
          type: Date,
          default: null,
        },
        current: {
          type: Boolean,
          default: false,
        },
        description: {
          type: String,
          trim: true,
          default: "",
        },
      },
    ],

    education: [
      {
        institution: {
          type: String,
          trim: true,
          required: true,
        },
        degree: {
          type: String,
          trim: true,
          default: "",
        },
        fieldOfStudy: {
          type: String,
          trim: true,
          default: "",
        },
        startDate: {
          type: Date,
          default: null,
        },
        endDate: {
          type: Date,
          default: null,
        },
        grade: {
          type: String,
          trim: true,
          default: "",
        },
        description: {
          type: String,
          trim: true,
          default: "",
        },
      },
    ],

    resume: {
      url: {
        type: String,
        trim: true,
        default: null,
      },
      originalName: {
        type: String,
        trim: true,
        default: null,
      },
      mimeType: {
        type: String,
        trim: true,
        default: null,
      },
      size: {
        type: Number,
        default: 0,
      },
      uploadedAt: {
        type: Date,
        default: null,
      },
    },

    profileImage: {
      type: String,
      trim: true,
      default: null,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },

    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.index({ companyId: 1 });
userSchema.index({ role: 1 });
userSchema.index({ companyId: 1, role: 1, isActive: 1 });
userSchema.index({ companyId: 1, createdAt: -1 });
userSchema.index({ role: 1, isActive: 1 });

module.exports = mongoose.model("User", userSchema);
