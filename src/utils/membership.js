const { Op, Transaction } = require('sequelize');
const { getSequelize } = require('../config/database');
const initModels = require('../models');

const dayMs = 24 * 60 * 60 * 1000;
const getModels = () => initModels(getSequelize());
const dateOnly = value => new Date(value).toISOString().slice(0, 10);

const getCurrentMembership = async (userId, transaction) => {
  const { UserSubscription, MembershipPlan } = getModels();
  const now = new Date();
  const subscription = await UserSubscription.findOne({
    where: { user_id: userId, status: 'active', starts_at: { [Op.lte]: now }, ends_at: { [Op.gt]: now } },
    include: [{ model: MembershipPlan, as: 'plan' }],
    order: [['ends_at', 'DESC']], transaction
  });
  if (subscription) return { plan: { ...subscription.plan.toJSON(), ...subscription.plan_snapshot }, subscription };
  await UserSubscription.update({ status: 'expired' }, {
    where: { user_id: userId, status: 'active', ends_at: { [Op.lte]: now } }, transaction
  });
  let plan = await MembershipPlan.findOne({ where: { code: 'free' }, transaction });
  if (!plan) {
    const defaults = require('./ensureMembershipData').DEFAULT_PLANS;
    for (const entry of defaults) await MembershipPlan.findOrCreate({ where: { code: entry.code }, defaults: entry, transaction });
    plan = await MembershipPlan.findOne({ where: { code: 'free' }, transaction });
  }
  if (!plan) throw new Error('Chưa khởi tạo gói FREE.');
  return { plan, subscription: null };
};

const getCurrentQuota = async (userId, { transaction, lock = false } = {}) => {
  const { User, UserQuota, UserSubscription, Product } = getModels();
  const user = await User.findByPk(userId, { transaction, ...(lock ? { lock: transaction?.LOCK.UPDATE } : {}) });
  if (!user) throw Object.assign(new Error('Không tìm thấy tài khoản.'), { status: 404 });
  const { plan, subscription } = await getCurrentMembership(userId, transaction);
  const now = new Date();
  let periodStart;
  let periodEnd;
  if (subscription) {
    periodStart = dateOnly(subscription.starts_at);
    periodEnd = dateOnly(subscription.ends_at);
  } else {
    const latestSubscription = await UserSubscription.findOne({ where: { user_id: userId, ends_at: { [Op.lte]: now } }, order: [['ends_at', 'DESC']], transaction });
    const accountStart = latestSubscription ? new Date(latestSubscription.ends_at) : new Date(user.createdAt || user.created_at || now);
    const cycleDays = Math.max(1, Number(plan.cycle_days));
    const elapsedCycles = Math.max(0, Math.floor((now - accountStart) / (cycleDays * dayMs)));
    periodStart = dateOnly(new Date(accountStart.getTime() + elapsedCycles * cycleDays * dayMs));
    periodEnd = dateOnly(new Date(accountStart.getTime() + (elapsedCycles + 1) * cycleDays * dayMs));
  }
  const where = { user_id: userId, period_start: periodStart };
  let quota = await UserQuota.findOne({ where, transaction, ...(lock ? { lock: transaction?.LOCK.UPDATE } : {}) });
  if (!quota) {
    try {
      quota = await UserQuota.create({
        ...where, period_end: periodEnd, plan_code: plan.code,
        listing_limit: plan.listing_quota, active_listing_limit: plan.active_listing_limit,
        boost_limit: plan.boost_quota, vip_limit: plan.vip_quota
      }, { transaction });
    } catch (error) {
      if (error.name !== 'SequelizeUniqueConstraintError') throw error;
      quota = await UserQuota.findOne({ where, transaction, ...(lock ? { lock: transaction?.LOCK.UPDATE } : {}) });
    }
  } else if (quota.plan_code !== plan.code) {
    await quota.update({
      period_end: periodEnd, plan_code: plan.code, listing_limit: plan.listing_quota,
      active_listing_limit: plan.active_listing_limit, boost_limit: plan.boost_quota,
      vip_limit: plan.vip_quota
    }, { transaction });
  }
  const active = await Product.findAll({ where: { user_id: userId, status: ['approved', 'pending'], quota_hidden: false }, order: [['created_at', 'ASC'], ['id', 'ASC']], transaction });
  if (active.length > Number(quota.active_listing_limit)) {
    await Product.update({ quota_hidden: true }, { where: { id: active.slice(Number(quota.active_listing_limit)).map(product => product.id) }, transaction });
  }
  return { user, plan, subscription, quota };
};

const quotaSummary = ({ plan, subscription, quota }, activeListings = 0) => ({
  plan: { code: plan.code, name: plan.name, price: Number(plan.price), cycle_days: plan.cycle_days,
    seller_badge: plan.seller_badge, advanced_stats: plan.advanced_stats, private_store: plan.private_store },
  subscription: subscription ? { starts_at: subscription.starts_at, ends_at: subscription.ends_at, status: subscription.status } : null,
  period: { starts_at: quota.period_start, ends_at: quota.period_end },
  quotas: {
    listings: { limit: quota.listing_limit, used: quota.listing_used, extra: quota.extra_listings,
      remaining: Math.max(0, quota.listing_limit + quota.extra_listings - quota.listing_used) },
    active_listings: { limit: quota.active_listing_limit, used: activeListings,
      remaining: Math.max(0, quota.active_listing_limit - activeListings) },
    boosts: { limit: quota.boost_limit, used: quota.boost_used, remaining: Math.max(0, quota.boost_limit - quota.boost_used) },
    vip: { limit: quota.vip_limit, used: quota.vip_used, remaining: Math.max(0, quota.vip_limit - quota.vip_used) }
  }
});

const countActiveListings = (Product, userId, transaction) => Product.count({
  where: { user_id: userId, status: ['approved', 'pending'], quota_hidden: false }, transaction
});

const usageLog = (QuotaUsageLog, values, transaction) => QuotaUsageLog.create(values, { transaction });

const transactionOptions = () => getSequelize().getDialect() === 'sqlite' ? { type: Transaction.TYPES.IMMEDIATE } : {};

module.exports = { getModels, getCurrentMembership, getCurrentQuota, quotaSummary, countActiveListings, usageLog, transactionOptions, dayMs, dateOnly };
