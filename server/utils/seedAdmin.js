const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');
const env = require('../config/env');

async function seedInitialAdmin() {
  const existingCount = await Admin.countDocuments();
  if (existingCount > 0) {
    return;
  }

  const salt = await bcrypt.genSalt(12);
  const passwordHash = await bcrypt.hash(String(env.initialAdminPassword), salt);

  await Admin.create({
    username: env.initialAdminUsername,
    passwordHash,
  });

  console.log(`Initial super admin seeded (username: ${env.initialAdminUsername})`);
}

module.exports = seedInitialAdmin;
