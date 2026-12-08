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
    experienceInput: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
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
      enum: ['Positive', 'Neutral', 'Constructive Feedback'],
      default: 'Positive',
    },
    length: {
      type: String,
      enum: ['short', 'medium', 'detailed'],
      default: 'medium',
    },
    language: {
      type: String,
      enum: ['English', 'Hindi', 'Gujarati'],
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
  },
  {
    timestamps: true,
    collection: 'ReviewGenerations',
  }
);

module.exports = mongoose.model('ReviewGeneration', reviewGenerationSchema);
