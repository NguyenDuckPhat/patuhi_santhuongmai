const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Đảm bảo các thư mục lưu ảnh tồn tại
const ensureDirExists = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

const productUploadDir = path.join(__dirname, '../../public/uploads/products');
const avatarUploadDir = path.join(__dirname, '../../public/uploads/avatars');
const chatUploadDir = path.join(__dirname, '../../public/uploads/chats');

ensureDirExists(productUploadDir);
ensureDirExists(avatarUploadDir);
ensureDirExists(chatUploadDir);

// Cấu hình storage cho ảnh sản phẩm
const productStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureDirExists(productUploadDir);
    cb(null, productUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `prod-${uniqueSuffix}${ext}`);
  }
});

// Cấu hình storage cho avatar người dùng
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureDirExists(avatarUploadDir);
    cb(null, avatarUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `avatar-${uniqueSuffix}${ext}`);
  }
});

const chatStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureDirExists(chatUploadDir);
    cb(null, chatUploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `chat-${uniqueSuffix}${ext}`);
  }
});

// Bộ lọc định dạng file ảnh hợp lệ
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp|gif/;
  const ext = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mime = allowedTypes.test(file.mimetype);

  if (ext && mime) {
    cb(null, true);
  } else {
    cb(new Error('Chỉ chấp nhận các file ảnh có định dạng JPG, JPEG, PNG, WEBP, GIF!'), false);
  }
};

// Ảnh và video dùng chung kho media sản phẩm; avatar/chat vẫn chỉ nhận ảnh.
const productMimeTypes = {
  '.jpg': ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  '.jpeg': ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  '.png': ['image/png', 'image/x-png'], '.webp': ['image/webp'], '.gif': ['image/gif'],
  '.mp4': ['video/mp4'], '.webm': ['video/webm'], '.mov': ['video/quicktime']
};
const receiveProductMedia = multer({
  storage: productStorage,
  limits: { fileSize: 50 * 1024 * 1024, files: 7 },
  fileFilter(req, file, cb) {
    const allowed = productMimeTypes[path.extname(file.originalname).toLowerCase()];
    if (allowed?.includes(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error('Chỉ chấp nhận ảnh JPG, PNG, WEBP, GIF và video MP4, WEBM, MOV.'), { status: 400 }));
  }
}).array('images', 7);

const uploadProductImages = (req, res, next) => {
  res.on('finish', () => {
    if (res.statusCode < 400) return;
    for (const file of req.files || []) fs.unlink(file.path, () => {});
  });
  receiveProductMedia(req, res, error => {
    if (error) {
      error.status = 400;
      if (error.code === 'LIMIT_FILE_SIZE') error.message = 'Mỗi video tối đa 50 MB; mỗi ảnh tối đa 5 MB.';
      if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') error.message = 'Chỉ được tải tối đa 5 ảnh và 2 video qua trường images.';
      return next(error);
    }
    if ((req.files || []).some(file => file.mimetype.startsWith('image/') && file.size > 5 * 1024 * 1024)) {
      return res.status(400).json({ success: false, message: 'Mỗi ảnh tối đa 5 MB.' });
    }
    // Luôn lưu ảnh trước video để các danh sách sản phẩm tiếp tục dùng ảnh bìa.
    req.files?.sort((a, b) => Number(a.mimetype.startsWith('video/')) - Number(b.mimetype.startsWith('video/')));
    next();
  });
};

// Upload avatar người dùng (1 ảnh, tối đa 2MB)
const uploadAvatar = multer({
  storage: avatarStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter
}).single('avatar');

const uploadChatImage = multer({
  storage: chatStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpe?g|png|webp|gif|mp4|webm|mov)$/i.test(path.extname(file.originalname)) && /^(image\/(jpeg|jpg|png|webp|gif)|video\/(mp4|webm|quicktime))$/i.test(file.mimetype);
    cb(allowed ? null : new Error('Chỉ chấp nhận ảnh hoặc video hợp lệ!'), allowed);
  }
}).single('image');

module.exports = {
  uploadProductImages,
  uploadAvatar,
  uploadChatImage
};
