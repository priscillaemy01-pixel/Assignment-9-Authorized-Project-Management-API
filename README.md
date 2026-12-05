# Authorized Project Management API

A Node.js, Express, and SQLite API for managing users, projects, and tasks with role-based access control.

## Requirements

- Node.js and npm
- A local `.env` file containing `JWT_SECRET`

Create `.env` in the project root and set a private random secret. For example, generate one in terminal:

node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"


Copy the generated value into `.env`:

JWT_SECRET=put-your-generated-value-here
PORT=3000


## Initialize and run

From the project root:

npm install
npm run setup
npm run seed
npm start


The API is at `http://localhost:3000`. SQLite is stored in `task_management.db` by default. Set in `.env` to use a different database path.

The seed script creates demo accounts:

Employee:  `john@company.com`  `password123` 
Manager:`sarah@company.com`  `password123` 
Admin: `mike@company.com`  `password123` 



## Authentication

For protected routes, pass the token returned by `/api/login` as:

```http
Authorization: Bearer <token>
```

In Postman, choose **Authorization → Bearer Token** and paste the token. New registrations receive the `employee` role. Manager access includes managers and admins; admin access is restricted to admins.

## Routes

All request bodies below are JSON. IDs in paths are database record IDs.

| POST | `/api/register` | Public | Register an employee. |
| POST | `/api/login` | Public | Log in and receive a token. |
| POST | `/api/logout` | Public | Return a logout message. |
| GET | `/api/me` | Authenticated | Get the current user. |
| GET | `/api/projects` | Authenticated | List projects. |
| POST | `/api/projects` | Manager/Admin | Create a project. |
| PUT | `/api/projects/:id` | Manager/Admin | Update a project. |
| POST | `/api/projects/:id/tasks` | Manager/Admin | Create a task. |
| DELETE | `/api/tasks/:id` | Manager/Admin | Delete a task. |
| GET | `/api/users` | Admin | List users. |
| DELETE | `/api/projects/:id` | Admin | Delete a project. |

For example, to create a task in project 1, send `POST http://localhost:3000/api/projects/1/tasks` with the task JSON above and a manager/admin token. The response includes the created task's ID, which can be used with `DELETE /api/tasks/:id`.

## Postman quick start

1. Send `POST http://localhost:3000/api/login` with a demo account's email and password as raw JSON.
2. Copy the `token` from the response.
3. For each protected request, set **Authorization** to **Bearer Token** and paste the token.
4. Choose the HTTP method and path from the routes table. For requests with a body, select **Body → raw → JSON**.

An employee token should receive `403 Forbidden` on manager/admin routes; a manager token should receive `403 Forbidden` on admin-only routes. Missing or invalid tokens receive `401 Unauthorized`.
