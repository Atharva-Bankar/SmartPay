const Notification = require('../models/Notification');
const User = require('../models/User');
const Employee = require('../models/Employee');

// Get notifications for user
exports.getNotifications = async (req, res) => {
  try {
    const { limit, unreadOnly } = req.query;
    
    let query = { recipient: req.user.id };
    
    if (unreadOnly === 'true') {
      query.isRead = false;
    }
    
    let notificationsQuery = Notification.find(query)
      .populate('sender', 'name')
      .sort({ createdAt: -1 });
    
    if (limit) {
      notificationsQuery = notificationsQuery.limit(parseInt(limit));
    }
    
    const notifications = await notificationsQuery;
    
    // Get unread count
    const unreadCount = await Notification.countDocuments({
      recipient: req.user.id,
      isRead: false
    });
    
    res.json({
      notifications,
      unreadCount
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Mark notification as read
exports.markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    
    // Check if user is the recipient
    if (notification.recipient.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    notification.isRead = true;
    await notification.save();
    
    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Mark all notifications as read
exports.markAllAsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user.id, isRead: false },
      { isRead: true }
    );
    
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Delete notification
exports.deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    
    // Check if user is the recipient
    if (notification.recipient.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    await notification.remove();
    
    res.json({ message: 'Notification deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Helper function to create notification (to be used by other controllers)
exports.createNotification = async ({ recipientId, senderId, type, title, message, relatedId, relatedModel }) => {
  try {
    await Notification.create({
      recipient: recipientId,
      sender: senderId,
      type,
      title,
      message,
      relatedId,
      relatedModel
    });
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};
