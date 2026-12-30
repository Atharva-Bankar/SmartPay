const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');

// Get notifications for user
router.get('/', protect, notificationController.getNotifications);

// Mark notification as read
router.put('/:id/read', protect, notificationController.markAsRead);

// Mark all notifications as read
router.put('/read-all', protect, notificationController.markAllAsRead);

// Delete notification
router.delete('/:id', protect, notificationController.deleteNotification);

module.exports = router;
