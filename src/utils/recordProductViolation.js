const DEFAULT_VIOLATION_BAN_THRESHOLD = 5;

const getViolationBanThreshold = () => {
  const configuredThreshold = Number(process.env.PRODUCT_VIOLATION_BAN_THRESHOLD);
  return Number.isSafeInteger(configuredThreshold) && configuredThreshold > 0
    ? configuredThreshold
    : DEFAULT_VIOLATION_BAN_THRESHOLD;
};

// Chỉ tính mỗi sản phẩm một lần, kể cả khi sản phẩm có nhiều báo cáo hoặc bị xử lý nhiều lần.
const recordProductViolation = async ({ Product, User, productId, userId, transaction }) => {
  const threshold = getViolationBanThreshold();
  const [updatedCount] = await Product.update(
    { violation_sanctioned: true },
    { where: { id: productId, violation_sanctioned: false }, transaction }
  );

  const user = await User.findByPk(userId, { transaction, lock: transaction?.LOCK.UPDATE });
  if (!user) return { counted: false, violationCount: 0, threshold, locked: false, newlyLocked: false, userId };

  const counted = updatedCount > 0 && user.role !== 'admin';
  if (counted) {
    await User.increment('removed_violations_count', {
      by: 1,
      where: { id: userId },
      transaction
    });
    await user.reload({ transaction });
  }

  const newlyLocked = counted && user.status !== 'locked' &&
    Number(user.removed_violations_count) >= threshold;
  if (newlyLocked) {
    user.status = 'locked';
    await user.save({ transaction });
  }

  return {
    counted,
    violationCount: Number(user.removed_violations_count) || 0,
    threshold,
    locked: user.status === 'locked',
    newlyLocked,
    userId
  };
};

module.exports = { DEFAULT_VIOLATION_BAN_THRESHOLD, getViolationBanThreshold, recordProductViolation };
