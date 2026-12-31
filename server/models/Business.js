const mongoose = require('mongoose');

const BUSINESS_CATEGORIES = [
  'Restaurant',
  'Hotel',
  'Cafe',
  'Resort',
  'Gym',
  'Salon',
  'Hospital',
  'Shopping Store',
  'Other',
];

const SUPPORTED_LANGUAGES = ['auto', 'English', 'Hinglish', 'Gujlish', 'Hindi', 'Gujarati'];

const businessSchema = new mongoose.Schema(
  {
    businessId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      enum: BUSINESS_CATEGORIES,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    logo: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 250,
    },
    googleReviewUrl: {
      type: String,
      required: true,
      trim: true,
    },
    whatsappNumber: {
      type: String,
      trim: true,
      default: '',
    },
    whatsappUrl: {
      type: String,
      trim: true,
      default: '',
    },
    whatsappEnabled: {
      type: Boolean,
      default: true,
    },
    instagramUsername: {
      type: String,
      trim: true,
      default: '',
    },
    instagramUrl: {
      type: String,
      trim: true,
      default: '',
    },
    instagramEnabled: {
      type: Boolean,
      default: true,
    },
    preferredLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: 'auto',
    },
    welcomeMessage: {
      type: String,
      trim: true,
      default: 'We value your feedback! Share your honest experience with us.',
      maxlength: 250,
    },
    themeColor: {
      type: String,
      trim: true,
      default: '#C6A76A',
    },
    themeBorderColor: {
      type: String,
      trim: true,
      default: '#C6A76A',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    qrVersion: {
      type: Number,
      default: 1,
    },
    // Additive admin flag: hide a business from the default admin list without
    // ever deleting the record, its ID, URL, QR data or counters.
    // Existing records default to false, so they remain fully visible.
    archived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'Businesses',
  }
);

businessSchema.statics.CATEGORIES = BUSINESS_CATEGORIES;
businessSchema.statics.LANGUAGES = SUPPORTED_LANGUAGES;

module.exports = mongoose.model('Business', businessSchema);
