const { Op } = require('sequelize');
const { getSequelize } = require('../config/database');
const initModels = require('../models');
const { generateChatIntent } = require('../services/aiChatService');

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 12;
const requestBuckets = new Map();

const isRateLimited = (ip) => {
  const now = Date.now();
  if (requestBuckets.size > 500) {
    for (const [key, bucket] of requestBuckets) {
      if (now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) requestBuckets.delete(key);
    }
  }
  const bucket = requestBuckets.get(ip);

  if (!bucket || now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) {
    requestBuckets.set(ip, { startedAt: now, count: 1 });
    return false;
  }

  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) return true;
  bucket.count += 1;
  return false;
};

const searchProducts = async (filters) => {
  const sequelize = getSequelize();
  const { Product, ProductImage, Category } = initModels(sequelize);
  const where = {
    status: 'approved',
    quota_hidden: false,
    is_out_of_stock: false
  };

  let matchedCategory = null;
  if (filters.category) {
    matchedCategory = await Category.findOne({
      where: { name: { [Op.like]: `%${filters.category}%` } },
      attributes: ['id']
    });
    if (matchedCategory) where.category_id = matchedCategory.id;
  }

  // Nếu tên danh mục AI đoán không khớp danh mục thật, dùng nó như từ khóa thay vì trả rỗng.
  const searchTerms = [filters.keywords, !matchedCategory ? filters.category : ''].filter(Boolean);
  if (searchTerms.length) {
    where[Op.or] = searchTerms.flatMap(term => {
      const keyword = `%${term}%`;
      return [
        { title: { [Op.like]: keyword } },
        { description: { [Op.like]: keyword } },
        { brand: { [Op.like]: keyword } },
        { model: { [Op.like]: keyword } }
      ];
    });
  }

  if (filters.minPrice || filters.maxPrice) {
    where.price = {};
    if (filters.minPrice) where.price[Op.gte] = filters.minPrice;
    if (filters.maxPrice) where.price[Op.lte] = filters.maxPrice;
  }
  // Gemini uses "other" when the user did not specify a condition; that must not
  // hide otherwise matching products.
  if (filters.condition && filters.condition !== 'other') where.condition = filters.condition;
  if (filters.location) where.location = { [Op.like]: `%${filters.location}%` };

  const { count, rows } = await Product.findAndCountAll({
    where,
    include: [
      {
        model: ProductImage,
        as: 'images',
        attributes: ['id', 'image_url', 'is_primary'],
        separate: true,
        order: [['is_primary', 'DESC'], ['id', 'ASC']]
      },
      { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] }
    ],
    order: filters.maxPrice || filters.minPrice ? [['price', 'ASC']] : [['created_at', 'DESC']],
    limit: 6
  });

  return { total: count, products: rows.map(product => product.toJSON()) };
};

const chat = async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message || message.length > 1000) {
    return res.status(400).json({
      success: false,
      message: 'Tin nhắn cần có nội dung và không được dài quá 1.000 ký tự.'
    });
  }

  if (isRateLimited(req.ip || req.socket.remoteAddress || 'unknown')) {
    return res.status(429).json({ success: false, message: 'Bạn gửi tin hơi nhanh. Vui lòng chờ một chút rồi thử lại nhé.' });
  }

  try {
    const intent = await generateChatIntent({ message, history: req.body?.history });
    if (!intent.search) {
      return res.status(200).json({ success: true, data: { reply: intent.reply, products: [], total: 0 } });
    }

    const { filters } = intent;
    const hasSearchCriteria = Boolean(
      filters.keywords || filters.category || filters.minPrice || filters.maxPrice || filters.condition || filters.location
    );
    if (!hasSearchCriteria) {
      return res.status(200).json({
        success: true,
        data: {
          reply: 'Bro muốn tìm món gì? Cho mình biết tên sản phẩm, khoảng giá hoặc khu vực nhé.',
          products: [],
          total: 0
        }
      });
    }

    const result = await searchProducts(filters);
    const reply = result.total
      ? `${intent.reply}\n\nMình tìm thấy ${result.total} sản phẩm phù hợp. Đây là một vài tin đang có:`
      : `${intent.reply}\n\nHiện mình chưa tìm thấy sản phẩm phù hợp. Bro thử nới khoảng giá hoặc đổi từ khóa/khu vực nhé.`;

    return res.status(200).json({ success: true, data: { reply, ...result } });
  } catch (error) {
    if (error.code === 'AI_NOT_CONFIGURED') {
      return res.status(503).json({ success: false, message: error.message });
    }
    if (error.code === 'AI_PROVIDER_ERROR' && [400, 401, 403, 404].includes(error.providerStatus)) {
      return res.status(502).json({
        success: false,
        message: 'Cấu hình Gemini chưa hợp lệ. Bro kiểm tra GEMINI_API_KEY và GEMINI_MODEL trong file .env nhé.'
      });
    }
    if (error.code === 'AI_PROVIDER_ERROR' && error.providerStatus === 429) {
      return res.status(503).json({ success: false, message: 'AI đang hết hạn mức tạm thời. Bro thử lại sau nhé.' });
    }
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'AI phản hồi hơi lâu. Bro thử gửi lại sau nhé.' });
    }
    console.error('AI chat request failed:', error.code || error.name || 'unknown');
    return res.status(502).json({ success: false, message: 'AI đang bận hoặc chưa phản hồi được. Bro thử lại sau nhé.' });
  }
};

module.exports = { chat, searchProducts };
