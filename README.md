# SmartPay — Payroll, Attendance & Workforce Analytics Platform

[![CI](https://github.com/Atharva-Bankar/SmartPay/actions/workflows/ci.yml/badge.svg)](https://github.com/Atharva-Bankar/SmartPay/actions/workflows/ci.yml)

**SmartPay** is a full-stack HR, attendance, leave management, workforce analytics, and sample payroll platform built with **React 18**, **Vite**, **Tailwind CSS**, **Recharts**, **Node.js**, **Express**, **MongoDB**, **JWT**, and **PDFKit**.

> **Important Disclaimer:** Tax (`5% / 10%`) and other deduction (`8%`) formulas in SmartPay are **sample calculations for demonstration only** and do **not** represent verified legal, tax, or statutory payroll compliance. The earlier AI assistant placeholder was intentionally excluded from active routes and navigation until a real integration is implemented.

---

## Screenshots

| Admin Dashboard | Employee Directory |
|---|---|
| ![Admin Dashboard](docs/dashboard.png) | ![Employee Directory](docs/employees.png) |

| Sample Payslip & PDF | Workforce Analytics |
|---|---|
| ![Sample Payslip](docs/payslip.png) | ![Workforce Analytics](docs/analytics.png) |

---

## Key Features

- **Role-Based Access Control (`admin`, `manager`, `employee`)**:
  - Public self-registration is locked to `employee` and automatically creates a linked `Employee` record.
  - Auth middleware rejects deactivated/deleted accounts and attaches `req.user.employeeId` for strict ownership scoping.
  - Employees can only view their own profile, attendance, leaves, payrolls, and payslip PDFs.
- **Employee Management**:
  - Directory with escaped search, department/designation metadata, profile dossier (recent attendance, leave, and payroll), and deactivation.
  - Creating an employee links or provisions a login account cleanly; only admins can edit salary fields.
- **Attendance Tracking**:
  - Daily check-in/check-out with working-hour, late-minute, and early-leave tracking.
  - Admin/manager daily attendance summary endpoint (`/api/attendance/today`).
- **Leave Management**:
  - Leave requests (`casual`, `sick`, `earned`, `unpaid`), annual balance calculation (with accurate Dec 31st bounds), employee cancel, and admin/manager approve/reject.
  - Approved leave automatically creates corresponding attendance entries.
- **Sample Payroll & Streaming PDF Payslips**:
  - Generate monthly sample payroll runs with overtime and unpaid-leave deductions, mark records paid, and view department breakdowns.
  - Server-side binary PDF streaming via `PDFKit` (`GET /api/payslips/download/:id`) with strict ownership checks and a clear sample-calculation disclaimer — no temporary files written to disk.
- **Workforce Analytics**:
  - Live MongoDB aggregations for attendance rates, average working hours, department payroll breakdown, and data-driven summary notes (no mock/hardcoded stats).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 5, React Router 6, Tailwind CSS 3, Recharts, Axios |
| **Backend** | Node.js (v18+), Express 4, Mongoose 8, JWT, bcryptjs, PDFKit, Helmet, CORS |
| **Database** | MongoDB (Atlas or local MongoDB); disposable `mongodb-memory-server-core` for demo & tests |
| **Testing** | Node.js native test runner (`node:test`) |

---

## Project Structure

```text
Smartpay/
├── client/
│   ├── src/
│   │   ├── context/AuthContext.jsx   # JWT session wired to /api/auth/profile
│   │   ├── layouts/Layout.jsx        # Responsive sidebar, mobile drawer, role-aware nav
│   │   ├── pages/                    # Dashboard, Employees, Attendance, Leave, Payroll, Payslip, Analytics, Notifications, Profile, Auth
│   │   ├── services/api.js           # Axios client configured via VITE_API_URL
│   │   ├── App.jsx                   # ProtectedRoute & role guards
│   │   └── index.css
│   ├── .env.example
│   └── vite.config.js                # Dev proxy /api -> http://localhost:5000
├── server/
│   ├── src/
│   │   ├── config/database.js        # Validates MONGO_URI & 32+ char JWT_SECRET
│   │   ├── controllers/              # auth, employee, attendance, leave, payroll, payslip, analytics, department, notification, task, user
│   │   ├── middleware/               # JWT protect + employeeId lookup + role authorize
│   │   ├── models/                   # 9 Mongoose schemas
│   │   ├── routes/                   # REST API routes (including /api/analytics & /api/payslips)
│   │   ├── app.js                    # Express app, Helmet CSP, CORS, error handler, optional SERVE_UI
│   │   └── server.js                 # Startup entry
│   ├── tests/api.test.js             # Automated API & PDF integration tests
│   ├── local.cjs                     # Disposable in-memory demo launcher
│   └── .env.example
├── docs/                             # Screenshots
├── .gitignore
└── README.md
```

---

## Setup & Running Locally

### 1. Configure Environment Files
Copy the safe templates (never commit real `.env` files):
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Fill in `MONGO_URI`, a random 32+ character `JWT_SECRET`, `CLIENT_URL` (`http://localhost:5173`), and `VITE_API_URL` (`http://localhost:5000/api`).

### 2. Start Backend & Frontend
```bash
# Terminal 1 — Backend (http://localhost:5000)
cd server
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm install
npm run dev
```

### 3. Optional: Disposable In-Memory Demo
With `mongodb-memory-server-core` available in Node resolution and `client/dist` built (`VITE_API_URL=/api npm run build`):
```powershell
cd server
$env:DEMO_PASSWORD="YourTempDemoPassword123!"
node local.cjs
```
Open `http://127.0.0.1:5007` and log in with fictional demo accounts using your `DEMO_PASSWORD`:
- Admin: `admin@smartpay.test`
- Manager: `manager@smartpay.test`
- Employee: `riya@smartpay.test`

---

## Running Automated Tests

```bash
cd server
TEST_MONGO_URI="mongodb://127.0.0.1:27017" npm test
```
*(Or run with `mongodb-memory-server-core` available for a disposable in-memory database.)*

Verified test coverage (`3/3` suites passing):
- Auth role lock (public signup forced to `employee`), linked `Employee` creation, protected `/api/auth/profile`, and password-safe profile updates.
- Employee RBAC (blocks self-salary tampering & cross-employee reads), safe regex search, missing-imports profile fix.
- Attendance check-in/out & admin-only summary, leave approval & Dec 31st balance accuracy.
- Sample payroll generation, admin-only summary, mark-paid, direct PDF streaming ownership check (`403` for other employees), and real MongoDB analytics.

---

## Deployment Overview

- **Frontend (`client/`):** Deploy to Vercel/Netlify with `VITE_API_URL=https://<your-api-domain>/api`.
- **Backend (`server/`):** Deploy to Render/Railway with `MONGO_URI`, `DB_NAME`, `JWT_SECRET`, `CLIENT_URL=https://<your-frontend-domain>`, and `NODE_ENV=production`.
- **Single origin:** Build `client/dist` with `VITE_API_URL=/api` and start `server/` with `SERVE_UI=true`.

---

## Portfolio Summary

Built by **Atharva Bankar** (MCA, PIBM) — [GitHub](https://github.com/Atharva-Bankar)
