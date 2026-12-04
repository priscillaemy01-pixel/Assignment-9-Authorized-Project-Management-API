require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User, Project, Task } = require('./setup');

const demoUsers = [
  { username: 'john', email: 'john@company.com', role: 'employee' },
  { username: 'sarah', email: 'sarah@company.com', role: 'manager' },
  { username: 'mike', email: 'mike@company.com', role: 'admin' },
];

async function seedDatabase() {
  try {
    await sequelize.authenticate();
    await sequelize.sync();

    for (const demoUser of demoUsers) {
      const password = await bcrypt.hash('password123', 10);
      const [user, created] = await User.findOrCreate({
        where: { email: demoUser.email },
        defaults: { ...demoUser, password },
      });

      if (!created) {
        await user.update({
          username: demoUser.username,
          password,
          role: demoUser.role,
        });
      }

      for (let projectNumber = 1; projectNumber <= 2; projectNumber += 1) {
        const projectName = `${demoUser.username}'s Project ${projectNumber}`;
        const [project] = await Project.findOrCreate({
          where: { userId: user.id, name: projectName },
          defaults: { userId: user.id, name: projectName },
        });

        for (let taskNumber = 1; taskNumber <= 2; taskNumber += 1) {
          const title = `${projectName} - Task ${taskNumber}`;
          await Task.findOrCreate({
            where: { projectId: project.id, title },
            defaults: { projectId: project.id, title },
          });
        }
      }
    }

    console.log('Seeded 3 demo users, 6 projects, and 12 tasks.');
    console.log('Demo password for each account: password123');
  } catch (error) {
    console.error(`Unable to seed database: ${error.message}`);
    process.exitCode = 1;
  } finally {
    try {
      await sequelize.close();
    } catch (error) {
      console.error(`Unable to close database: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

seedDatabase();
