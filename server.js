require('dotenv').config();
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const { sequelize, User, Project, Task } = require('./database/setup');

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret === 'your-jwt-secret-key-here' || jwtSecret.length < 32) {
  throw new Error('Set a random JWT_SECRET of at least 32 characters in the .env file.');
}

const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '24h';

const app = express();
app.use(express.json());

function requireAuth(req, res, next) {
  const authorization = req.get('authorization');
  const bearerMatch = authorization && authorization.match(/^Bearer\s+(.+)$/i);

  if (!bearerMatch) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  let payload;
  try {
    payload = jwt.verify(bearerMatch[1], jwtSecret);
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }

  if (
    typeof payload === 'string' ||
    !Number.isInteger(Number(payload.id)) ||
    !['employee', 'manager', 'admin'].includes(payload.role) ||
    typeof payload.name !== 'string' ||
    typeof payload.email !== 'string'
  ) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }

  req.user = {
    id: Number(payload.id),
    name: payload.name,
    username: payload.name,
    email: payload.email,
    role: payload.role,
  };
  return next();
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    return next();
  };
}

function requireManager(req, res, next) {
  return requireAuth(req, res, () => {
    if (!['manager', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Manager or admin access required.' });
    }

    return next();
  });
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required.' });
    }

    return next();
  });
}

function parsePositiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function findEmployee(id) {
  return User.findOne({
    where: { id, role: 'employee' },
    attributes: ['id'],
  });
}

app.post('/api/register', async (req, res, next) => {
  const { username, email, password } = req.body || {};

  if (
    typeof username !== 'string' ||
    !username.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return res.status(400).json({
      error: 'username, email, and password are required.',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existingUser = await User.findOne({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(400).json({
        error: 'A user with this email already exists.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      username: username.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'employee',
    });
    const token = jwt.sign(
      {
        id: user.id,
        name: user.username,
        email: user.email,
        role: user.role,
      },
      jwtSecret,
      { expiresIn: jwtExpiresIn }
    );

    return res.status(201).json({
      message: 'User registered successfully.',
      token,
      user: {
        id: user.id,
        name: user.username,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/login', async (req, res, next) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'email and password are required.' });
  }

  try {
    const user = await User.findOne({
      where: { email: email.trim().toLowerCase() },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      {
        id: user.id,
        name: user.username,
        email: user.email,
        role: user.role,
      },
      jwtSecret,
      { expiresIn: jwtExpiresIn }
    );

    return res.status(200).json({
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        name: user.username,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/logout', (req, res) => {
  return res.json({ message: 'Logout successful.' });
});

app.get('/api/me', requireAuth, (req, res) => {
  return res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

app.get(
  '/api/projects',
  requireAuth,
  authorizeRoles('employee', 'manager', 'admin'),
  async (req, res, next) => {
    try {
      const query = {
        order: [['id', 'ASC']],
      };

      if (req.user.role === 'employee') {
        query.where = { userId: req.user.id };
      }

      const projects = await Project.findAll(query);

      return res.json({ projects });
    } catch (error) {
      return next(error);
    }
  }
);

app.post('/api/projects', requireManager, async (req, res, next) => {
  const { name, userId: requestedUserId } = req.body || {};
  const userId = parsePositiveId(requestedUserId);

  if (typeof name !== 'string' || !name.trim() || !userId) {
    return res.status(400).json({ error: 'name and a valid employee userId are required.' });
  }

  try {
    const employee = await findEmployee(userId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const project = await Project.create({ name: name.trim(), userId });
    return res.status(201).json({ project });
  } catch (error) {
    return next(error);
  }
});

app.put('/api/projects/:id', requireManager, async (req, res, next) => {
  const projectId = parsePositiveId(req.params.id);
  const { name, userId: requestedUserId } = req.body || {};

  if (!projectId) {
    return res.status(400).json({ error: 'A valid project id is required.' });
  }
  if (name === undefined && requestedUserId === undefined) {
    return res.status(400).json({ error: 'Provide a project name or employee userId to update.' });
  }
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return res.status(400).json({ error: 'name must be a non-empty string.' });
  }

  try {
    const project = await Project.findByPk(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const updates = {};
    if (name !== undefined) {
      updates.name = name.trim();
    }
    if (requestedUserId !== undefined) {
      const userId = parsePositiveId(requestedUserId);
      if (!userId) {
        return res.status(400).json({ error: 'userId must be a valid employee id.' });
      }

      const employee = await findEmployee(userId);
      if (!employee) {
        return res.status(404).json({ error: 'Employee not found.' });
      }
      updates.userId = userId;
    }

    await project.update(updates);
    return res.json({ project });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/projects/:id/tasks', requireManager, async (req, res, next) => {
  const projectId = parsePositiveId(req.params.id);
  const { title, assignedUserId: requestedUserId } = req.body || {};
  const assignedUserId = parsePositiveId(requestedUserId);

  if (!projectId) {
    return res.status(400).json({ error: 'A valid project id is required.' });
  }
  if (typeof title !== 'string' || !title.trim() || !assignedUserId) {
    return res.status(400).json({
      error: 'title and a valid employee assignedUserId are required.',
    });
  }

  try {
    const project = await Project.findByPk(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const employee = await findEmployee(assignedUserId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const task = await Task.create({
      title: title.trim(),
      projectId,
      assignedUserId,
    });
    return res.status(201).json({ task });
  } catch (error) {
    return next(error);
  }
});

app.delete('/api/tasks/:id', requireManager, async (req, res, next) => {
  const taskId = parsePositiveId(req.params.id);
  if (!taskId) {
    return res.status(400).json({ error: 'A valid task id is required.' });
  }

  try {
    const task = await Task.findByPk(taskId);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    await task.destroy();
    return res.json({ message: 'Task deleted successfully.' });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/users', requireAdmin, async (req, res, next) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'username', 'email', 'role'],
      order: [['id', 'ASC']],
    });
    return res.json({ users });
  } catch (error) {
    return next(error);
  }
});

app.delete('/api/projects/:id', requireAdmin, async (req, res, next) => {
  const projectId = parsePositiveId(req.params.id);
  if (!projectId) {
    return res.status(400).json({ error: 'A valid project id is required.' });
  }

  try {
    const project = await Project.findByPk(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    await sequelize.transaction(async (transaction) => {
      await Task.destroy({ where: { projectId }, transaction });
      await project.destroy({ transaction });
    });

    return res.json({ message: 'Project deleted successfully.' });
  } catch (error) {
    return next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  return res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  await sequelize.authenticate();
  await sequelize.sync();

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Unable to start server: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  app,
  sequelize,
  User,
  requireAuth,
  authorizeRoles,
  requireManager,
  requireAdmin,
};
