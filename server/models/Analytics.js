const mongoose = require('mongoose');

const EVENT_TYPES = [
  'page_visit',
  'qr_visit',
  'review_generation',
  'copy_click',
  'google_redirect_click',
  'whatsapp_click',
  'instagram_click',
];

const analyticsSchema = new mongoose.Schema(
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
    eventType: {
      type: String,
      required: true,
      enum: EVENT_TYPES,
      index: true,
    },
    sessionId: {
      type: String,
      default: '',
      index: true,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: 'Analytics',
  }
);

analyticsSchema.index({ businessObjectId: 1, eventType: 1, createdAt: -1 });
analyticsSchema.statics.EVENT_TYPES = EVENT_TYPES;

module.exports = mongoose.model('Analytics', analyticsSchema);
