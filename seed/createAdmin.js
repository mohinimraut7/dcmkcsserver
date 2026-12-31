const mongoose = require('mongoose');
const { connectDb } = require('../config/db');
const { createUser } = require('../utils/users');

// Usage: npm run create-admin -- <user id>
async function main() {
  await connectDb();
  const { user, password } = await createUser({
    userId: process.argv[2] || 'superadmin', role: 'superadmin', name: { en: 'System Administrator', mr: 'प्रणाली प्रशासक' }, position: { en: 'Superadmin', mr: 'सुपरॲडमिन' },
  });
  console.log(`User ID: ${user.userId}\nPassword: ${password}\nChange this password after the first login.`);
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
