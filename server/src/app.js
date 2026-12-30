const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { protect } = require('./middleware/authMiddleware');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const payrollRoutes = require('./routes/payrollRoutes');
const payslipRoutes = require('./routes/payslipRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const taskRoutes = require('./routes/taskRoutes');

const app = express();
const clientOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(express.json({ limit: '1mb' }));
app.use(cors({ origin: clientOrigin, credentials: true }));
app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", clientOrigin],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'https:'],
    },
  },
}));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', protect, userRoutes);
app.use('/api/employees', protect, employeeRoutes);
app.use('/api/departments', protect, departmentRoutes);
app.use('/api/attendance', protect, attendanceRoutes);
app.use('/api/leaves', protect, leaveRoutes);
app.use('/api/payroll', protect, payrollRoutes);
app.use('/api/payslips', protect, payslipRoutes);
app.use('/api/analytics', protect, analyticsRoutes);
app.use('/api/notifications', protect, notificationRoutes);
app.use('/api/tasks', protect, taskRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'SmartPay API' });
});

// Optionally serve built SPA from the API origin
if (process.env.SERVE_UI === 'true') {
  const uiDir = path.join(__dirname, '../../client/dist');
  app.use(express.static(uiDir));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.sendFile(path.join(uiDir, 'index.html'));
  });
}

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to SmartPay API' });
});

app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(404).json({ message: 'Resource not found' });
  if (err.code === 11000) return res.status(400).json({ message: 'Duplicate record already exists' });
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
  }
  console.error(err);
  const status = err.statusCode || 500;
  res.status(status).json({ message: status < 500 ? err.message : 'Server error' });
});

module.exports = app;
