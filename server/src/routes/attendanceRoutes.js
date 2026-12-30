const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/check-in', protect, attendanceController.checkIn);
router.post('/check-out', protect, attendanceController.checkOut);
router.get('/today', protect, authorize('admin', 'manager'), attendanceController.getTodayAttendance);
router.get('/', protect, attendanceController.getAttendance);

module.exports = router;
