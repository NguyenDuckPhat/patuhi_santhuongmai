const isProductVideo = value => /\.(mp4|webm|mov)(?:[?#]|$)/i.test(value || '');

function productMediaError(urls) {
  const videos = urls.filter(isProductVideo).length;
  const images = urls.length - videos;
  if (images > 5) return 'Bạn chỉ được tải lên tối đa 5 hình ảnh.';
  if (videos > 2) return 'Bạn chỉ được tải lên tối đa 2 video.';
  if (videos && !images) return 'Vui lòng thêm ít nhất một ảnh làm ảnh bìa cho sản phẩm.';
  return '';
}

module.exports = { isProductVideo, productMediaError };
