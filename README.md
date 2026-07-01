# Backend Developer Intern — Project Assignment

A REST API with JWT authentication, role-based access control (user/admin),
and full CRUD on a `Task` entity — plus a small vanilla-JS frontend to
exercise it. Built to match the assignment's evaluation criteria: REST
design, database schema, security practices, working frontend integration,
and scalability readiness.

```
project/
├── backend/          Express + MongoDB API (JWT auth, RBAC, CRUD, Swagger)
├── frontend/          Vanilla HTML/CSS/JS UI (register, login, task dashboard)
├── postman_collection.json
├── SCALABILITY.md
└── README.md          (this file)
```

## Tech stack
- **Backend:** Node.js, Express, MongoDB + Mongoose, JWT (`jsonwebtoken`),
  `bcryptjs` for password hashing, `express-validator` for input validation,
  `helmet` + `express-rate-limit` + `express-mongo-sanitize` for security,
  `swagger-jsdoc` + `swagger-ui-express` for live API docs.
- **Frontend:** No framework, no build step — plain HTML/CSS/JS calling
  `fetch()` against the API.

## 1. Prerequisites
- Node.js 18+
- A MongoDB instance — either:
  - Local MongoDB (`mongod` running on `27017`), **or**
  - A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (get a
    connection string)

## 2. Backend setup

```bash
cd backend
npm install
cp .env.example .env
# edit .env: set MONGO_URI, JWT_SECRET, JWT_REFRESH_SECRET
npm run dev        # nodemon, restarts on file change
# or: npm start
```

The API starts on `http://localhost:5000` by default. You should see:
```
MongoDB connected: ...
Server running in development mode on port 5000
Swagger docs available at http://localhost:5000/api-docs
```

### Bootstrapping an admin account
Public registration always creates a `user`-role account (this is
intentional — see [Security notes](#security-notes) below). To get an
admin account for testing role-based routes:

```bash
# Option A: seed script (edit ADMIN_EMAIL/ADMIN_PASSWORD in .env first, optional)
npm run seed:admin

# Option B: register normally, then flip the role directly in MongoDB
# db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

### API documentation
Interactive Swagger UI: **http://localhost:5000/api-docs**
Raw OpenAPI JSON: **http://localhost:5000/api-docs.json**

A ready-to-import Postman collection is also included at
`postman_collection.json` (root of this repo) — it auto-captures your
access token after login/register so you can immediately call protected
routes.

## 3. Frontend setup
No build step. Just open the file or serve it statically:

```bash
cd frontend
# any static server works, e.g.:
npx serve .
# or simply open frontend/index.html directly in a browser
```

On first load, open the "API settings" panel on the login screen and
confirm the API Base URL matches your backend (default
`http://localhost:5000/api/v1`). Then register a user, log in, and use the
dashboard to create/edit/delete tasks. If you seeded/promoted an admin
account, logging in as that user reveals an "View admin summary" link that
hits the admin-only aggregate endpoint.

## 4. API overview

| Method | Endpoint                     | Auth         | Description                              |
|--------|-------------------------------|--------------|-------------------------------------------|
| POST   | `/api/v1/auth/register`       | Public       | Create a user account                     |
| POST   | `/api/v1/auth/login`          | Public       | Log in, receive access + refresh tokens   |
| POST   | `/api/v1/auth/refresh`        | Public*      | Exchange refresh token for new access token |
| GET    | `/api/v1/auth/me`              | JWT          | Get current user's profile                |
| GET    | `/api/v1/tasks`                | JWT          | List tasks (own tasks; admins see all)    |
| POST   | `/api/v1/tasks`                | JWT          | Create a task                             |
| GET    | `/api/v1/tasks/:id`            | JWT          | Get a single task (owner or admin)        |
| PUT    | `/api/v1/tasks/:id`             | JWT          | Update a task (owner or admin)            |
| DELETE | `/api/v1/tasks/:id`             | JWT          | Delete a task (owner or admin)            |
| GET    | `/api/v1/tasks/admin/summary`  | JWT + admin  | Task counts grouped by status             |
| GET    | `/health`                      | Public       | Liveness check                            |

\* requires a valid refresh token in the body, not a bearer header.

All responses follow a consistent shape:
```json
{ "success": true, "data": { ... } }
{ "success": false, "message": "...", "errors": ["optional", "field errors"] }
```

## 5. Database schema

**User**
| Field     | Type    | Notes                                  |
|-----------|---------|------------------------------------------|
| name      | String  | required                                 |
| email     | String  | required, unique, lowercased             |
| password  | String  | required, bcrypt-hashed, never returned  |
| role      | String  | `user` \| `admin`, defaults to `user`    |
| isActive  | Boolean | defaults to `true`                       |
| timestamps| —       | `createdAt` / `updatedAt`                |

**Task**
| Field       | Type      | Notes                                          |
|-------------|-----------|--------------------------------------------------|
| title       | String    | required, max 150 chars                          |
| description | String    | optional, max 2000 chars                         |
| status      | String    | `pending` \| `in-progress` \| `completed`        |
| priority    | String    | `low` \| `medium` \| `high`                      |
| owner       | ObjectId  | ref → `User`, required                           |
| timestamps  | —         | `createdAt` / `updatedAt`                        |

Indexed on `{ owner: 1, createdAt: -1 }` for the common "my tasks, newest
first" query.

## 6. Security notes
- Passwords are hashed with **bcrypt** (12 salt rounds), never stored or
  returned in plaintext.
- **JWT** access tokens (short-lived, default 1 day) + refresh tokens
  (default 7 days) so a stolen access token has a limited blast radius.
- **Role is never accepted from the registration payload** — every
  public signup is forced to `role: "user"` server-side, so a crafted
  request body can't self-promote to admin. Admins are created via the
  seed script or by an existing admin.
- **RBAC middleware** (`authorize('admin')`) protects admin-only routes;
  ownership checks in the task controller ensure a regular user can only
  read/update/delete their *own* tasks, while admins can act on any task.
- **Input validation** via `express-validator` on every write endpoint;
  centralized error handler normalizes Mongoose/JWT/validation errors into
  consistent JSON.
- **`express-mongo-sanitize`** strips `$`/`.` operators from user input to
  prevent NoSQL injection.
- **`helmet`** sets secure HTTP headers; **CORS** is restricted to an
  allow-list via `CORS_ORIGIN`.
- **Rate limiting**: a global limiter on `/api/*`, plus a stricter limiter
  specifically on `/auth/login` and `/auth/register` to slow down
  credential-stuffing/brute-force attempts.
- Request bodies are size-capped (`10kb`) to reduce payload-based abuse.

## 7. Testing this yourself
- `npm run dev` in `backend/`, confirm `http://localhost:5000/health`
  returns `200`.
- Import `postman_collection.json` into Postman, run Register → Login →
  Create Task → List Tasks → Update Task → Delete Task in order (tokens are
  captured automatically by collection test scripts).
- Or just use the frontend end-to-end: register, log in, create a couple
  of tasks, edit one, delete one, filter by status, and (with an admin
  account) view the summary.

## 8. Scalability
See [`SCALABILITY.md`](./SCALABILITY.md) for a short note on horizontal
scaling, database scaling, caching, and where a microservices split would
make sense as the product grows.

## 9. What I'd add with more time
- Automated test suite (Jest + Supertest) wired into CI
- Refresh tokens moved to httpOnly cookies instead of response body/localStorage
- Redis-backed rate limiting and refresh-token revocation list (logout)
- Docker + docker-compose for one-command local spin-up (app + Mongo)
- Structured logging (Pino) and request tracing
