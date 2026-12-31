const mongoose = require('mongoose');
const Business = require('./server/models/Business');

mongoose.connect('mongodb://127.0.0.1:27017/tt_ai_review_generator')
  .then(async () => {
    const businesses = await Business.find({}).lean();
    console.log('Found', businesses.length, 'businesses:');
    businesses.forEach(b => {
      console.log('  - ' + b.businessName + ' (ID: ' + b._id + ', slug: ' + b.slug + ', archived: ' + !!b.archived + ')');
    });
    await mongoose.disconnect();
  })
  .catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
  });