
const { getSequelize } = require('../config/database');

const initModels = (sequelizeInstance) => {
  const sequelize = sequelizeInstance || getSequelize();
  const SiteSetting = require('./SiteSetting')(sequelize);

  const User = require('./User')(sequelize);
  const Category = require('./Category')(sequelize);
  const Product = require('./Product')(sequelize);
  const ProductImage = require('./ProductImage')(sequelize);
  const Favorite = require('./Favorite')(sequelize);
  const Conversation = require('./Conversation')(sequelize);
  const Message = require('./Message')(sequelize);
  const Report = require('./Report')(sequelize);
  const Comment = require('./Comment')(sequelize);
  const SellerFollow = require('./SellerFollow')(sequelize);
  const Order = require('./Order')(sequelize);
  const OrderStatusHistory = require('./OrderStatusHistory')(sequelize);
  const PromotionPurchase = require('./PromotionPurchase')(sequelize);
  const ProductDeletionRequest = require('./ProductDeletionRequest')(sequelize);
  const Notification = require('./Notification')(sequelize);
  const MembershipPlan = require('./MembershipPlan')(sequelize);
  const UserSubscription = require('./UserSubscription')(sequelize);
  const UserQuota = require('./UserQuota')(sequelize);
  const ServicePackage = require('./ServicePackage')(sequelize);
  const ListingPromotion = require('./ListingPromotion')(sequelize);
  const PaymentOrder = require('./PaymentOrder')(sequelize);
  const PaymentTransaction = require('./PaymentTransaction')(sequelize);
  const QuotaUsageLog = require('./QuotaUsageLog')(sequelize);

  // Quan hệ User - Product
  User.hasMany(Product, { foreignKey: 'user_id', as: 'products', onDelete: 'CASCADE' });
  Product.belongsTo(User, { foreignKey: 'user_id', as: 'seller' });

  User.hasMany(UserSubscription, { foreignKey: 'user_id', as: 'subscriptions', onDelete: 'CASCADE' });
  UserSubscription.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  MembershipPlan.hasMany(UserSubscription, { foreignKey: 'plan_id', as: 'subscriptions', onDelete: 'RESTRICT' });
  UserSubscription.belongsTo(MembershipPlan, { foreignKey: 'plan_id', as: 'plan' });
  MembershipPlan.hasMany(PaymentOrder, { foreignKey: 'item_code', sourceKey: 'code', constraints: false, as: 'paymentOrders' });
  MembershipPlan.hasMany(UserQuota, { foreignKey: 'plan_code', sourceKey: 'code', constraints: false, as: 'quotas' });
  User.hasMany(UserQuota, { foreignKey: 'user_id', as: 'quotas', onDelete: 'CASCADE' });
  UserQuota.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  UserQuota.belongsTo(MembershipPlan, { foreignKey: 'plan_code', targetKey: 'code', constraints: false, as: 'plan' });
  User.hasMany(PaymentOrder, { foreignKey: 'user_id', as: 'paymentOrders', onDelete: 'CASCADE' });
  PaymentOrder.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  PaymentOrder.hasMany(PaymentTransaction, { foreignKey: 'payment_order_id', as: 'transactions', onDelete: 'CASCADE' });
  PaymentTransaction.belongsTo(PaymentOrder, { foreignKey: 'payment_order_id', as: 'paymentOrder' });
  PaymentOrder.hasMany(ListingPromotion, { foreignKey: 'payment_order_id', as: 'listingPromotions', onDelete: 'SET NULL' });
  ListingPromotion.belongsTo(PaymentOrder, { foreignKey: 'payment_order_id', as: 'paymentOrder' });
  User.hasMany(ListingPromotion, { foreignKey: 'user_id', as: 'listingPromotions', onDelete: 'CASCADE' });
  ListingPromotion.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Product.hasMany(ListingPromotion, { foreignKey: 'product_id', as: 'promotions', onDelete: 'CASCADE' });
  ListingPromotion.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
  UserQuota.hasMany(QuotaUsageLog, { foreignKey: 'quota_id', as: 'usageLogs', onDelete: 'SET NULL' });
  QuotaUsageLog.belongsTo(UserQuota, { foreignKey: 'quota_id', as: 'quota', onDelete: 'SET NULL' });
  Product.hasMany(QuotaUsageLog, { foreignKey: 'product_id', as: 'quotaUsageLogs', onDelete: 'SET NULL' });
  QuotaUsageLog.belongsTo(Product, { foreignKey: 'product_id', as: 'product', onDelete: 'SET NULL' });
  User.hasMany(QuotaUsageLog, { foreignKey: 'user_id', as: 'quotaUsage', onDelete: 'CASCADE' });
  QuotaUsageLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  PaymentOrder.belongsTo(MembershipPlan, { foreignKey: 'item_code', targetKey: 'code', constraints: false, as: 'membershipPlan' });

  // Quan hệ Category - Product
  Category.hasMany(Product, { foreignKey: 'category_id', as: 'products', onDelete: 'RESTRICT' });
  Product.belongsTo(Category, { foreignKey: 'category_id', as: 'category' });

  // Quan hệ Product - ProductImage
  Product.hasMany(ProductImage, { foreignKey: 'product_id', as: 'images', onDelete: 'CASCADE' });
  ProductImage.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  // Quan hệ User - Favorite - Product
  User.hasMany(Favorite, { foreignKey: 'user_id', as: 'favorites', onDelete: 'CASCADE' });
  Favorite.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

  Product.hasMany(Favorite, { foreignKey: 'product_id', as: 'favorites', onDelete: 'CASCADE' });
  Favorite.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  User.belongsToMany(Product, {
    through: Favorite,
    foreignKey: 'user_id',
    otherKey: 'product_id',
    as: 'favoritedProducts'
  });

  Product.belongsToMany(User, {
    through: Favorite,
    foreignKey: 'product_id',
    otherKey: 'user_id',
    as: 'favoritedBy'
  });

  // Quan hệ Conversation & Message
  Product.hasMany(Conversation, { foreignKey: 'product_id', as: 'conversations', onDelete: 'CASCADE' });
  Conversation.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  User.hasMany(Conversation, { foreignKey: 'buyer_id', as: 'buyerConversations', onDelete: 'CASCADE' });
  User.hasMany(Conversation, { foreignKey: 'seller_id', as: 'sellerConversations', onDelete: 'CASCADE' });
  Conversation.belongsTo(User, { foreignKey: 'buyer_id', as: 'buyer' });
  Conversation.belongsTo(User, { foreignKey: 'seller_id', as: 'seller' });

  Conversation.hasMany(Message, { foreignKey: 'conversation_id', as: 'messages', onDelete: 'CASCADE' });
  Message.belongsTo(Conversation, { foreignKey: 'conversation_id', as: 'conversation' });
  Message.belongsTo(User, { foreignKey: 'sender_id', as: 'sender' });

  // Quan hệ Report
  User.hasMany(Report, { foreignKey: 'reporter_id', as: 'reports', onDelete: 'CASCADE' });
  Report.belongsTo(User, { foreignKey: 'reporter_id', as: 'reporter' });

  Product.hasMany(Report, { foreignKey: 'product_id', as: 'reports', onDelete: 'CASCADE' });
  Report.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  // Quan hệ User - Product - Comment
  User.hasMany(Comment, { foreignKey: 'user_id', as: 'comments', onDelete: 'CASCADE' });
  Comment.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Product.hasMany(Comment, { foreignKey: 'product_id', as: 'comments', onDelete: 'CASCADE' });
  Comment.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
  Comment.hasMany(Comment, { foreignKey: 'parent_id', as: 'replies', onDelete: 'CASCADE' });
  Comment.belongsTo(Comment, { foreignKey: 'parent_id', as: 'parent', onDelete: 'CASCADE' });

  // Thông báo chỉ gửi cho tài khoản nhận và giữ liên kết tới người tương tác.
  User.hasMany(Notification, { foreignKey: 'recipient_id', as: 'notifications', onDelete: 'CASCADE' });
  Notification.belongsTo(User, { foreignKey: 'recipient_id', as: 'recipient' });
  User.hasMany(Notification, { foreignKey: 'actor_id', as: 'sentNotifications', onDelete: 'CASCADE' });
  Notification.belongsTo(User, { foreignKey: 'actor_id', as: 'actor' });
  Product.hasMany(Notification, { foreignKey: 'product_id', as: 'notifications', onDelete: 'CASCADE' });
  Notification.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
  Comment.hasOne(Notification, { foreignKey: 'comment_id', as: 'notification', onDelete: 'CASCADE' });
  Notification.belongsTo(Comment, { foreignKey: 'comment_id', as: 'comment' });

  // Đánh giá gắn với đơn hàng đã mua (null với bình luận thường).
  Order.hasMany(Comment, { foreignKey: 'order_id', as: 'reviews', onDelete: 'SET NULL' });
  Comment.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

  // Quan hệ Order - User - Product
  // SET NULL để giữ lịch sử đơn khi tin đăng/user bị xóa.
  User.hasMany(Order, { foreignKey: 'buyer_id', as: 'buyerOrders', onDelete: 'RESTRICT' });
  User.hasMany(Order, { foreignKey: 'seller_id', as: 'sellerOrders', onDelete: 'SET NULL' });
  Order.belongsTo(User, { foreignKey: 'buyer_id', as: 'buyer' });
  Order.belongsTo(User, { foreignKey: 'seller_id', as: 'seller' });

  Product.hasMany(Order, { foreignKey: 'product_id', as: 'orders', onDelete: 'SET NULL' });
  Order.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  // Lịch sử trạng thái đơn hàng
  Order.hasMany(OrderStatusHistory, { foreignKey: 'order_id', as: 'statusHistory', onDelete: 'CASCADE' });
  OrderStatusHistory.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
  User.hasMany(OrderStatusHistory, { foreignKey: 'changed_by', as: 'orderStatusChanges', onDelete: 'SET NULL' });
  OrderStatusHistory.belongsTo(User, { foreignKey: 'changed_by', as: 'changedBy' });

  User.hasMany(PromotionPurchase, { foreignKey: 'user_id', as: 'promotionPurchases', onDelete: 'CASCADE' });
  PromotionPurchase.belongsTo(User, { foreignKey: 'user_id', as: 'buyer' });
  User.hasMany(PromotionPurchase, { foreignKey: 'reviewed_by', as: 'reviewedPromotionPurchases', onDelete: 'SET NULL' });
  PromotionPurchase.belongsTo(User, { foreignKey: 'reviewed_by', as: 'reviewer' });
  Product.hasMany(PromotionPurchase, { foreignKey: 'product_id', as: 'promotionPurchases', onDelete: 'SET NULL' });
  PromotionPurchase.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  Product.hasMany(ProductDeletionRequest, { foreignKey: 'product_id', as: 'deletionRequests', onDelete: 'SET NULL' });
  ProductDeletionRequest.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
  User.hasMany(ProductDeletionRequest, { foreignKey: 'user_id', as: 'productDeletionRequests', onDelete: 'CASCADE' });
  ProductDeletionRequest.belongsTo(User, { foreignKey: 'user_id', as: 'requester' });
  User.hasMany(ProductDeletionRequest, { foreignKey: 'reviewed_by', as: 'reviewedDeletionRequests', onDelete: 'SET NULL' });
  ProductDeletionRequest.belongsTo(User, { foreignKey: 'reviewed_by', as: 'reviewer' });

  return {
    sequelize,
    SiteSetting,
    User,
    Category,
    Product,
    ProductImage,
    Favorite,
    Conversation,
    Message,
    Report,
    Comment,
    SellerFollow,
    Order,
    OrderStatusHistory,
    PromotionPurchase,
    ProductDeletionRequest,
    Notification,
    MembershipPlan,
    UserSubscription,
    UserQuota,
    ServicePackage,
    ListingPromotion,
    PaymentOrder,
    PaymentTransaction,
    QuotaUsageLog
  };
};

module.exports = initModels;
