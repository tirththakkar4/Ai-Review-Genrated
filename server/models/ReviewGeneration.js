const mongoose = require('mongoose');

const reviewGenerationSchema = new mongoose.Schema(
  {
    businessId: {
      type: String,
      required: true,
      index: true,
    },
    businessObjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    // Optional now: customers may leave this empty
    experienceInput: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    // No longer collected from the form. Kept only so old saved records stay valid.
    likedMostInput: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    additionalFeedback: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    sentiment: {
      type: String,
      enum: ['Auto', 'Positive', 'Neutral', 'Constructive Feedback'],
      default: 'Auto',
    },
    length: {
      type: String,
      enum: ['short', 'medium', 'detailed'],
      default: 'medium',
    },
    language: {
      type: String,
      enum: ['English', 'Hinglish', 'Gujlish', 'Hindi', 'Gujarati', 'auto'],
      default: 'English',
    },
    generatedText: {
      type: String,
      required: true,
    },
    aiProvider: {
      type: String,
      default: '',
    },
    modelUsed: {
      type: String,
      default: '',
    },
    sessionId: {
      type: String,
      default: '',
    },
    // Additive admin flag: hide an archive record from public-facing lists
    // without deleting it. Old records default to false.
    archived: {
      type: Boolean,
      default: false,
      index: true,
    },
    writingStyle: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'ReviewGenerations',
  }
);

module.exports = mongoose.model('ReviewGeneration', reviewGenerationSchema);
