const { Op, Transaction } = require('sequelize');
const fs = require('fs');
const path = require('path');
const { getSequelize } = require('../config/database');
const initModels = require('../models');
const { recordProductViolation } = require('../utils/recordProductViolation');
const { getCurrentQuota, countActiveListings, transactionOptions, usageLog } = require('../utils/membership');
const parseProductWarranty = require('../utils/productWarranty');
const parseProductSaleDetails = require('../utils/productSaleDetails');
const { isProductVideo, productMediaError } = require('../utils/productMedia');

const getModels = () => initModels(getSequelize());
const isValidProductPrice = (value) => {
  if ((typeof value !== 'string' && typeof value !== 'number') || (typeof value === 'string' && !value.trim())) return false;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0;
};
const invalidProductPriceResponse = (res) => res.status(400).json({
  success: false,
  message: 'Giá bán phải là số hợp lệ và không được âm.',
  errors: [{ field: 'price', msg: 'Giá bán phải là số hợp lệ và không được âm.' }]
});

const getOrCreateCustomCategory = async (Category, name) => {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > 100) return null;

  const slug = trimmedName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return null;

  const [category] = await Category.findOrCreate({
    where: { slug },
    defaults: { name: trimmedName, slug, icon: 'bi-grid' }
  });
  return category;
};

// 1. Xem danh sách sản phẩm (Hỗ trợ tìm kiếm, lọc theo danh mục, lọc theo giá, phân trang, sắp xếp)
const getProducts = async (req, res) => {
  try {
    const {
      q,                 // Từ khóa tìm kiếm
      category_id,       // Lọc theo danh mục
      min_price,         // Lọc giá tối thiểu
      max_price,         // Lọc giá tối đa
      condition,         // Lọc tình trạng (new, like_new, used)
      location,          // Lọc khu vực
      sort = 'newest',   // Sắp xếp: newest, price_asc, price_desc, views
      page = 1,          // Trang hiện tại
      limit = 12         // Số sản phẩm mỗi trang
    } = req.query;

    const { Product, ProductImage, Category, User, Favorite } = getModels();

    for (const field of ['min_price', 'max_price']) {
      const value = req.query[field];
      if (value === undefined || value === '') continue;
      const amount = Number(value);
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ success: false, message: 'Giá lọc phải là số không âm.' });
      }
    }

  const where = {
    status: 'approved', // Mặc định chỉ hiển thị tin đã được quản trị viên duyệt
    quota_hidden: false,
    is_out_of_stock: false
  };

    // Tìm kiếm theo từ khóa trong tiêu đề hoặc mô tả
    if (q && q.trim()) {
      where[Op.or] = [
        { title: { [Op.like]: `%${q.trim()}%` } },
        { description: { [Op.like]: `%${q.trim()}%` } }
      ];
    }

    // Lọc theo danh mục
    if (category_id) {
      where.category_id = category_id;
    }

    // Lọc theo tình trạng
    if (condition) {
      where.condition = condition;
    }

    // Lọc theo khu vực
    if (location) {
      where.location = { [Op.like]: `%${location.trim()}%` };
    }

    // Lọc theo khoảng giá
    if (min_price || max_price) {
      where.price = {};
      if (min_price) where.price[Op.gte] = parseFloat(min_price);
      if (max_price) where.price[Op.lte] = parseFloat(max_price);
    }

    // Sắp xếp
    let order = [['created_at', 'DESC']];
    if (sort === 'newest') {
      const dialect = getSequelize().getDialect();
      if (dialect === 'sqlite') {
        order = [
          [getSequelize().literal("CASE WHEN datetime(Product.vip_until) > datetime('now') THEN 1 ELSE 0 END"), 'DESC'],
          [getSequelize().literal("CASE WHEN datetime(Product.featured_until) > datetime('now') THEN 1 ELSE 0 END"), 'DESC'],
          [getSequelize().literal('CASE WHEN Product.bumped_at > Product.created_at THEN Product.bumped_at ELSE Product.created_at END'), 'DESC'],
          ['id', 'DESC']
        ];
      } else {
        const now = new Date().toISOString().replace('T', ' ').replace('Z', '');
        order = [
          [getSequelize().literal(`CASE WHEN Product.vip_until > '${now}' THEN 1 ELSE 0 END`), 'DESC'],
          [getSequelize().literal(`CASE WHEN Product.featured_until > '${now}' THEN 1 ELSE 0 END`), 'DESC'],
          [getSequelize().literal('CASE WHEN Product.bumped_at > Product.created_at THEN Product.bumped_at ELSE Product.created_at END'), 'DESC'],
          ['id', 'DESC']
        ];
      }
    }
    if (sort === 'price_asc') order = [['price', 'ASC']];
    if (sort === 'recent') order = [['created_at', 'DESC'], ['id', 'DESC']];
    if (sort === 'price_desc') order = [['price', 'DESC']];
    if (sort === 'views') order = [['views', 'DESC']];

    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);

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
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name', 'slug']
        },
        {
          model: User,
          as: 'seller',
          attributes: ['id', 'username', 'full_name', 'avatar', 'phone']
        }
      ],
      order,
      limit: parseInt(limit),
      offset: parseInt(offset),
      subQuery: false,
      distinct: true
    });

    // Nếu người dùng đã đăng nhập, đánh dấu các sản phẩm đã yêu thích
    let favoritedProductIds = new Set();
    if (req.user) {
      const userFavs = await Favorite.findAll({
        where: { user_id: req.user.id },
        attributes: ['product_id']
      });
      favoritedProductIds = new Set(userFavs.map(f => f.product_id));
    }

    const formattedProducts = rows.map(prod => {
      const p = prod.toJSON();
      p.is_favorited = favoritedProductIds.has(prod.id);
      return p;
    });

    return res.status(200).json({
      success: true,
      data: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(count / limit),
        products: formattedProducts
      }
    });
  } catch (error) {
    console.error('Lỗi lấy danh sách sản phẩm:', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi tải danh sách sản phẩm.',
      error: error.message
    });
  }
};

// 2. Xem chi tiết sản phẩm
const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const { Product, ProductImage, Category, User, Favorite } = getModels();

    const product = await Product.findByPk(id, {
      include: [
        {
          model: ProductImage,
          as: 'images',
          attributes: ['id', 'image_url', 'is_primary']
        },
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name', 'slug', 'description']
        },
        {
          model: User,
          as: 'seller',
          attributes: ['id', 'username', 'full_name', 'avatar', 'phone', 'createdAt']
        }
      ]
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm này.'
      });
    }

    // Nếu sản phẩm chưa duyệt hoặc bị từ chối/ẩn, chỉ chủ sở hữu hoặc admin mới xem được
    const isOwner = req.user && req.user.id === product.user_id;
    const isAdmin = req.user && req.user.role === 'admin';
    if ((product.status !== 'approved' || product.quota_hidden) && !isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Sản phẩm này hiện chưa được công khai hoặc đang chờ kiểm duyệt.'
      });
    }

    // Tăng lượt xem (không tăng nếu là chủ tin xem)
    if (!isOwner) {
      product.views += 1;
      await product.save({ silent: true });
    }

    // Kiểm tra xem user hiện tại đã yêu thích sản phẩm này chưa
    let isFavorited = false;
    if (req.user) {
      const fav = await Favorite.findOne({
        where: { user_id: req.user.id, product_id: product.id }
      });
      isFavorited = !!fav;
    }

    // Lấy 4 sản phẩm liên quan cùng danh mục
    const relatedProducts = await Product.findAll({
      where: {
        category_id: product.category_id,
        id: { [Op.ne]: product.id },
        status: 'approved',
        quota_hidden: false
      },
      include: [{ model: ProductImage, as: 'images', attributes: ['id', 'image_url', 'is_primary'] }],
      limit: 4,
      order: [['created_at', 'DESC']]
    });

    const productData = product.toJSON();
    productData.is_favorited = isFavorited;
    productData.is_owner = isOwner;
    if (isOwner || isAdmin) {
      const { UserSubscription, MembershipPlan } = getModels();
      const now = new Date();
      const subscription = await UserSubscription.findOne({ where: { user_id: product.user_id, status: 'active', starts_at: { [Op.lte]: now }, ends_at: { [Op.gt]: now } }, include: [{ model: MembershipPlan, as: 'plan' }], order: [['ends_at', 'DESC']] });
      productData.seller_membership = subscription
        ? { code: subscription.plan.code, badge: subscription.plan_snapshot?.seller_badge || subscription.plan.seller_badge }
        : { code: 'free', badge: 'Thường' };
    }

    return res.status(200).json({
      success: true,
      data: {
        product: productData,
        relatedProducts
      }
    });
  } catch (error) {
    console.error('Lỗi xem chi tiết sản phẩm:', error);
    return res.status(500).json({
      success: false,
      message: 'Không thể xem chi tiết sản phẩm.',
      error: error.message
    });
  }
};

// 3. Đăng tin bán sản phẩm mới
const createProduct = async (req, res) => {
  try {
    const { title, description, price, category_id, category_name, brand, model, condition, condition_detail, location, phone_contact } = req.body;
    const { sequelize, Product, ProductImage, Category, User, QuotaUsageLog } = getModels();

    if (!isValidProductPrice(price)) return invalidProductPriceResponse(res);
    const mediaError = productMediaError((req.files || []).map(file => file.filename));
    if (mediaError) return res.status(400).json({ success: false, message: mediaError });
    let saleMetadata;
    try { saleMetadata = { ...parseProductWarranty(req.body), ...parseProductSaleDetails(req.body) }; }
    catch (error) { return res.status(400).json({ success: false, message: error.message, errors: [{ field: error.field, msg: error.message }] }); }

    // Tạo hoặc lấy danh mục nhập tay, hoặc kiểm tra danh mục đã chọn.
    const category = category_name
      ? await getOrCreateCustomCategory(Category, category_name)
      : await Category.findByPk(category_id);
    if (!category) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục sản phẩm không tồn tại.'
      });
    }

    // Tạo sản phẩm (Trạng thái mặc định: 'pending' chờ admin duyệt; Admin đăng thì 'approved' ngay)
    const initialStatus = req.user.role === 'admin' ? 'approved' : 'pending';

    const newProduct = await sequelize.transaction(transactionOptions(), async transaction => {
      const lockedUser = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
      let quota = null;
      if (req.user.role !== 'admin') {
        const state = await getCurrentQuota(req.user.id, { transaction, lock: true });
        quota = state.quota;
        const activeCount = await countActiveListings(Product, req.user.id, transaction);
        if (Number(quota.listing_used) >= Number(quota.listing_limit) + Number(quota.extra_listings)) {
          throw Object.assign(new Error('Bạn đã dùng hết lượt đăng trong chu kỳ hiện tại. Nâng cấp PRO/VIP hoặc mua thêm lượt đăng để tiếp tục.'), { status: 429, code: 'LISTING_QUOTA_EXHAUSTED' });
        }
        if (activeCount >= Number(quota.active_listing_limit)) {
          throw Object.assign(new Error(`Gói ${state.plan.name} giới hạn ${quota.active_listing_limit} tin đang hoạt động. Hãy ẩn hoặc đánh dấu đã bán một tin, hoặc nâng cấp gói.`), { status: 409, code: 'ACTIVE_LISTING_LIMIT' });
        }
      }
      const created = await Product.create({
        user_id: req.user.id,
        category_id: category.id,
        brand: brand ? brand.trim().slice(0, 100) : null,
        model: model ? model.trim().slice(0, 100) : null,
        title: title.trim(),
        description: description.trim(),
        price: Number(price),
        condition: condition || 'used',
        condition_detail: condition === 'other' && condition_detail ? condition_detail.trim().slice(0, 100) : null,
        location: location.trim(),
        phone_contact: phone_contact || req.user.phone || null,
        ...saleMetadata,
        status: initialStatus
      }, { transaction });
      if (req.files?.length) await ProductImage.bulkCreate(req.files.map((file, index) => ({
        product_id: created.id, image_url: `/uploads/products/${file.filename}`, is_primary: index === 0
      })), { transaction });
      if (quota) {
        await quota.increment('listing_used', { by: 1, transaction });
        await usageLog(QuotaUsageLog, { user_id: req.user.id, quota_id: quota.id, product_id: created.id, actor_id: req.user.id, action: 'create_listing', quantity: 1 }, transaction);
      }
      return created;
    });

    // Lấy lại thông tin chi tiết kèm ảnh vừa tạo
    const createdProduct = await Product.findByPk(newProduct.id, {
      include: [{ model: ProductImage, as: 'images' }, { model: Category, as: 'category' }]
    });

    return res.status(201).json({
      success: true,
      message: initialStatus === 'approved' 
        ? 'Đăng tin thành công và đã hiển thị công khai!' 
        : 'Đăng tin thành công! Tin của bạn đang chờ Quản trị viên kiểm duyệt.',
      data: {
        product: createdProduct
      }
    });
  } catch (error) {
    if (error.name === 'SequelizeForeignKeyConstraintError') return res.status(409).json({ success: false, message: 'Không thể tạo tin đăng lúc này do thay đổi hạn mức. Vui lòng thử lại.' });
    if (error.status) return res.status(error.status).json({ success: false, message: error.message, code: error.code });
    console.error('Lỗi đăng tin bán sản phẩm:', error);
    return res.status(500).json({
      success: false,
      message: 'Đã xảy ra lỗi khi đăng tin bán sản phẩm.',
      error: error.message
    });
  }
};

// 4. Sửa thông tin tin đăng
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, price, category_id, category_name, brand, model, condition, condition_detail, location, phone_contact, remove_image_ids } = req.body;
    const { Product, ProductImage, Category } = getModels();

    const product = await Product.findByPk(id, {
      include: [{ model: ProductImage, as: 'images' }]
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm cần sửa.'
      });
    }

    // Kiểm tra quyền: chỉ người đăng hoặc Quản trị viên mới được sửa
    if (product.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền chỉnh sửa tin đăng này.'
      });
    }

    if (price !== undefined && !isValidProductPrice(price)) return invalidProductPriceResponse(res);
    const removedIds = new Set((Array.isArray(remove_image_ids) ? remove_image_ids : String(remove_image_ids || '').split(',')).map(Number));
    const retainedMedia = product.images.filter(image => !removedIds.has(Number(image.id)));
    const mediaError = productMediaError([...retainedMedia.map(image => image.image_url), ...(req.files || []).map(file => file.filename)]);
    if (mediaError) return res.status(400).json({ success: false, message: mediaError });
    let saleMetadata;
    try { saleMetadata = { ...parseProductWarranty(req.body, product), ...parseProductSaleDetails(req.body) }; }
    catch (error) { return res.status(400).json({ success: false, message: error.message, errors: [{ field: error.field, msg: error.message }] }); }

    if (category_name) {
      const cat = await getOrCreateCustomCategory(Category, category_name);
      if (!cat) {
        return res.status(400).json({ success: false, message: 'Tên danh mục phải từ 1 đến 100 ký tự.' });
      }
      product.category_id = cat.id;
    } else if (category_id) {
      const cat = await Category.findByPk(category_id);
      if (!cat) {
        return res.status(400).json({ success: false, message: 'Danh mục không tồn tại.' });
      }
      product.category_id = category_id;
    }

    if (title) product.title = title.trim();
    if (brand !== undefined) product.brand = brand.trim().slice(0, 100) || null;
    if (model !== undefined) product.model = model.trim().slice(0, 100) || null;
    if (description) product.description = description.trim();
    if (price !== undefined) product.price = Number(price);
    if (condition) {
      product.condition = condition;
      product.condition_detail = condition === 'other' && condition_detail ? condition_detail.trim().slice(0, 100) : null;
    }
    if (location) product.location = location.trim();
    if (phone_contact !== undefined) product.phone_contact = phone_contact;
    Object.assign(product, saleMetadata);

    // Mọi lần thành viên sửa nội dung hoặc ảnh đều phải được admin duyệt lại.
    if (req.user.role !== 'admin') {
      product.status = 'pending';
      product.rejection_reason = null;
    }

    await product.save();

    // Xóa các ảnh được yêu cầu xóa (nếu có)
    if (remove_image_ids) {
      const idsToRemove = Array.isArray(remove_image_ids) 
        ? remove_image_ids 
        : remove_image_ids.split(',').map(i => parseInt(i.trim()));
      
      const imagesToDelete = await ProductImage.findAll({
        where: { id: idsToRemove, product_id: product.id }
      });

      for (const img of imagesToDelete) {
        const filePath = path.join(__dirname, '../../public', img.image_url);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
        await img.destroy();
      }
    }

    // Thêm các ảnh mới được tải lên
    if (req.files && req.files.length > 0) {
      const currentImageCount = await ProductImage.count({ where: { product_id: product.id } });
      const newImages = req.files.map((file, index) => ({
        product_id: product.id,
        image_url: `/uploads/products/${file.filename}`,
        is_primary: currentImageCount === 0 && index === 0
      }));
      await ProductImage.bulkCreate(newImages);
    }

    const media = await ProductImage.findAll({ where: { product_id: product.id }, order: [['id', 'ASC']] });
    const cover = media.find(image => image.is_primary && !isProductVideo(image.image_url)) || media.find(image => !isProductVideo(image.image_url));
    if (cover) {
      await ProductImage.update({ is_primary: false }, { where: { product_id: product.id } });
      await ProductImage.update({ is_primary: true }, { where: { id: cover.id } });
    }

    const updatedProduct = await Product.findByPk(product.id, {
      include: [{ model: ProductImage, as: 'images' }, { model: Category, as: 'category' }]
    });

    return res.status(200).json({
      success: true,
      message: req.user.role !== 'admin'
        ? 'Đã gửi cập nhật tin đăng! Tin đang chờ Quản trị viên duyệt và chưa hiển thị công khai.'
        : 'Cập nhật tin đăng thành công!',
      data: {
        product: updatedProduct
      }
    });
  } catch (error) {
    console.error('Lỗi cập nhật tin đăng:', error);
    return res.status(500).json({
      success: false,
      message: 'Không thể cập nhật tin đăng.',
      error: error.message
    });
  }
};

// 5. Xóa tin đăng (Kèm xóa các file ảnh trên đĩa)
const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { sequelize, Product, ProductImage, Report, User } = getModels();

    const product = await Product.findByPk(id, {
      include: [{ model: ProductImage, as: 'images' }]
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm cần xóa.'
      });
    }

    // Kiểm tra quyền xóa: Người đăng hoặc Quản trị viên
    if (product.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền xóa tin đăng này.'
      });
    }

    let sanction = null;
    await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async (transaction) => {
      const productToDelete = await Product.findByPk(id, { transaction });
      if (!productToDelete) return;

      // Chỉ việc admin xóa một tin đã có báo cáo mới tính là một lần vi phạm.
      if (req.user.role === 'admin') {
        const reportCount = await Report.count({
          where: {
            product_id: productToDelete.id,
            status: { [Op.in]: ['pending', 'reviewed', 'resolved'] }
          },
          transaction
        });
        if (reportCount > 0) {
          sanction = await recordProductViolation({
            Product,
            User,
            productId: productToDelete.id,
            userId: productToDelete.user_id,
            transaction
          });
        }
      }

      await productToDelete.destroy({ transaction });
    });

    // Xóa ảnh sau khi giao dịch DB thành công để tránh mất file nếu xóa bản ghi thất bại.
    for (const img of product.images || []) {
      const filePath = path.join(__dirname, '../../public', img.image_url);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          console.error('Lỗi khi xóa file ảnh:', e.message);
        }
      }
    }

    if (sanction?.newlyLocked) {
      req.app.get('io')?.in(`user_${sanction.userId}`).disconnectSockets(true);
    }

    return res.status(200).json({
      success: true,
      message: sanction?.newlyLocked
        ? `Đã xóa tin đăng. Tài khoản người bán tự động bị khóa sau ${sanction.violationCount}/${sanction.threshold} sản phẩm vi phạm bị gỡ.`
        : 'Xóa tin đăng thành công!',
      data: { sanction }
    });
  } catch (error) {
    console.error('Lỗi xóa tin đăng:', error);
    return res.status(500).json({
      success: false,
      message: 'Không thể xóa tin đăng.',
      error: error.message
    });
  }
};

// 6. Quản lý trạng thái tin đăng (Người bán đánh dấu 'sold' đã bán, 'hidden' ẩn tin, hoặc kích hoạt lại)
const updateProductStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const { Product } = getModels();

    const allowedStatuses = ['approved', 'pending', 'sold', 'hidden', 'rejected'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Trạng thái tin đăng không hợp lệ.'
      });
    }

    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm.'
      });
    }

    // Nếu không phải admin thì chỉ được chuyển trạng thái giữa 'sold' và 'hidden', hoặc đăng lại 'pending'
    if (req.user.role !== 'admin') {
      if (product.user_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thay đổi trạng thái của tin đăng này.'
        });
      }
      if (!['sold', 'hidden', 'pending'].includes(status)) {
        return res.status(403).json({
          success: false,
          message: 'Chỉ Quản trị viên mới có quyền duyệt hoặc từ chối tin đăng.'
        });
      }
      if (status === 'sold' && !['approved', 'sold'].includes(product.status)) {
        return res.status(403).json({
          success: false,
          message: 'Chỉ có thể đánh dấu đã bán cho tin đã được duyệt và đang công khai.'
        });
      }
    }

    product.status = status;
    if (['pending', 'approved'].includes(status)) product.rejection_reason = null;
    await product.save();

    return res.status(200).json({
      success: true,
      message: `Đã cập nhật trạng thái tin sang: ${status}`,
      data: {
        product
      }
    });
  } catch (error) {
    console.error('Lỗi cập nhật trạng thái tin:', error);
    return res.status(500).json({
      success: false,
      message: 'Không thể cập nhật trạng thái tin đăng.',
      error: error.message
    });
  }
};

// Ngừng bán vẫn giữ tin đã duyệt công khai; mở bán lại không sửa nội dung tin.
const updateProductAvailability = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const outOfStock = req.body?.is_out_of_stock;
    if (!Number.isSafeInteger(id) || id < 1 || typeof outOfStock !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Tình trạng còn hàng không hợp lệ.' });
    }
    const { sequelize, Product } = getModels();
    const product = await sequelize.transaction(
      sequelize.getDialect() === 'sqlite' ? { type: Transaction.TYPES.IMMEDIATE } : {},
      async transaction => {
        const product = await Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!product) throw Object.assign(new Error('Không tìm thấy sản phẩm.'), { status: 404 });
        if (product.user_id !== req.user.id && req.user.role !== 'admin') {
          throw Object.assign(new Error('Bạn chỉ được thay đổi tình trạng hàng của tin đăng của mình.'), { status: 403 });
        }
        if (product.status !== 'approved' || product.quota_hidden) {
          throw Object.assign(new Error('Chỉ có thể ngừng bán hoặc mở bán lại tin đã được duyệt và đang công khai.'), { status: 409 });
        }
        await product.update({ is_out_of_stock: outOfStock }, { transaction });
        return product;
      }
    );
    return res.json({
      success: true,
      message: outOfStock
        ? 'Đã chuyển thành Đã hết hàng. Sản phẩm vẫn hiển thị trên trang chủ và không nhận đơn mới.'
        : 'Đã mở bán lại. Khách hàng có thể đặt hàng sản phẩm.',
      data: { product }
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    console.error('Lỗi cập nhật tình trạng hàng:', error);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật tình trạng hàng.' });
  }
};

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  updateProductStatus,
  updateProductAvailability
};
