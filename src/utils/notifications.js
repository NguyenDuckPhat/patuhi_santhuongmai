const emitNotificationsUpdated = (req, recipientId) => {
  const io = req.app.get('io');
  if (io) io.to(`user_${recipientId}`).emit('notifications_updated');
};

module.exports = { emitNotificationsUpdated };
