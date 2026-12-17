let currentProduct = null;
let productGalleryImages = [];
let currentProductImageIndex = 0;
let productGalleryTransitionId = 0;
let sellerPhone = '';
let commentProductId = null;
// Đơn hàng ảo: chỉ tồn tại trong bộ nhớ JS của trang, không lưu DB / không gọi API.
let virtualOrder = null;
// Đơn hàng thật: kết quả trả về từ API sau khi đã lưu Database.
let realOrder = null;

document.addEventListener('DOMContentLoaded', () => {
  resetVirtualOrderState();
  resetRealOrderState();
  initProductGallery();

  document.getElementById('price-offer-amount')?.addEventListener('input', (event) => {
    event.currentTarget.setCustomValidity('');
  });

  // Xóa lỗi validate cũ khi người dùng nhập lại (đơn đặt)
  for (const id of ['virtual-order-name', 'virtual-order-phone', 'virtual-order-address', 'virtual-order-quantity']) {
    document.getElementById(id)?.addEventListener('input', (event) => {
      event.currentTarget.setCustomValidity('');
    });
  }
  document.getElementById('virtual-order-quantity')?.addEventListener('input', updateVirtualOrderTotal);

  // Đơn hàng thật: clear lỗi validate và cập nhật tổng tiền tạm tính trên UI.
  document.getElementById('real-order-quantity')?.addEventListener('input', updateRealOrderTotal);
  for (const id of ['real-order-name', 'real-order-phone', 'real-order-address', 'real-order-quantity']) {
    document.getElementById(id)?.addEventListener('input', (event) => {
      event.currentTarget.setCustomValidity('');
    });
  }

  const urlParts = window.location.pathname.split('/');
  const productId = urlParts[urlParts.length - 1];
  if (productId) {
    loadProductDetail(productId);
  }
});

// Trình duyệt có thể khôi phục trạng thái từ back/forward cache: xóa sạch đơn đặt.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    resetVirtualOrderState();
    resetRealOrderState();
  }
});

async function loadProductDetail(id) {
  try {
    const res = await fetch(`/api/products/${id}`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
      }
    });

    const json = await res.json();
    if (!res.ok) {
      document.getElementById('detail-loading').innerHTML = `
        <div class="alert alert-danger mx-auto max-w-500">
          <i class="bi bi-exclamation-circle me-2"></i>${json.message || 'Không thể tải tin đăng.'}
          <div class="mt-3"><a href="/" class="btn btn-sm btn-outline-danger">Quay lại trang chủ</a></div>
        </div>
      `;
      return;
    }

    const { product, relatedProducts } = json.data;
    currentProduct = product;
    ProductImageViewer.setRelated(relatedProducts);

    // Đợi auth để quyết định nút đặt hàng thật hay đơn tạm (tránh race với main.js).
    const viewer = await PatuhiApp.checkAuth();
    const isOwner = Boolean(product.is_owner) || Boolean(viewer && Number(viewer.id) === Number(product.user_id));
    document.getElementById('report-action').hidden = isOwner;
    renderProductStatus(product, isOwner);

    // Render UI Elements
    document.title = `${product.title} — Patuhi`;
    document.getElementById('breadcrumb-title').innerText = product.title;
    if (product.category) {
      document.getElementById('breadcrumb-category').innerText = product.category.name;
    }

    document.getElementById('detail-title').innerText = product.title;
  document.getElementById('detail-price').innerText = PatuhiApp.formatPrice(product.price);
  renderPromotionExpiry(product, isOwner);
    document.getElementById('detail-location').innerText = product.location;
    document.getElementById('detail-time').innerText = PatuhiApp.formatTimeAgo(product.created_at || product.createdAt);
    document.getElementById('detail-views').innerText = product.views;
    document.getElementById('detail-description').innerText = product.description;
    document.getElementById('detail-warranty-section').hidden = !product.has_warranty;
    document.getElementById('detail-warranty-duration').textContent = product.warranty_duration || '';
    document.getElementById('detail-warranty-policy').textContent = product.warranty_policy || '';
    const saleDetails = {
      is_negotiable: product.is_negotiable ? 'Có thể thương lượng' : '',
      defect_details: product.defect_details,
      accessories: product.accessories,
      delivery_method: { pickup: 'Nhận trực tiếp', shipping: 'Giao hàng', both: 'Nhận trực tiếp hoặc giao hàng' }[product.delivery_method],
      delivery_details: product.delivery_details,
      return_policy: product.return_policy
    };
    let hasSaleDetails = false;
    for (const [field, value] of Object.entries(saleDetails)) {
      const id = `detail-${field.replaceAll('_', '-')}`;
      document.getElementById(`${id}-row`).hidden = !value;
      document.getElementById(id).textContent = value || '';
      if (value) hasSaleDetails = true;
    }
    document.getElementById('detail-sale-section').hidden = !hasSaleDetails;
    for (const field of ['brand', 'model']) {
      const value = product[field];
      document.getElementById(`detail-${field}-row`).hidden = !value;
      document.getElementById(`detail-${field}`).innerText = value || '';
    }

    // Condition
    const condElem = document.getElementById('detail-condition');
    if (product.condition === 'new') {
      condElem.innerText = 'Mới 100%';
      condElem.className = 'badge bg-success condition-badge';
    } else if (product.condition === 'like_new') {
      condElem.innerText = 'Như mới 99%';
      condElem.className = 'badge bg-info text-dark condition-badge';
    } else if (product.condition === 'other') {
      condElem.innerText = product.condition_detail || 'Tình trạng khác';
      condElem.className = 'badge bg-secondary condition-badge';
    } else {
      condElem.innerText = 'Đã qua sử dụng';
      condElem.className = 'badge bg-secondary condition-badge';
    }

    // Favorite Button Status
    updateFavoriteButton(product.is_favorited);

    // Gallery
    renderProductGallery(product);

    // Seller Info
    renderSeller(product);
    document.getElementById('comment-rating-row').hidden = isOwner || product.status !== 'approved';

    renderProductActions(product, viewer, isOwner);

    // Show containers
    document.getElementById('detail-loading').classList.add('d-none');
    document.getElementById('col-left').classList.remove('d-none');
    document.getElementById('col-right').classList.remove('d-none');
    initComments(product.id);

    // Related Products
    if (relatedProducts && relatedProducts.length > 0) {
      document.getElementById('related-section').classList.remove('d-none');
      document.getElementById('related-list').innerHTML = relatedProducts.map(rp => {
        const img = (rp.images?.find(image => image.is_primary) || rp.images?.find(image => !/\.(mp4|webm|mov)$/i.test(image.image_url)))?.image_url || 'https://placehold.co/300x200';
        return `
          <div class="col">
            <div class="product-card">
              <div class="product-img-wrapper">
                <a href="/product/${rp.id}"><img src="${img}" alt="${rp.title}"></a>
                ${rp.is_out_of_stock ? '<span class="product-stock-badge">Đã hết hàng</span>' : ''}
              </div>
              <div class="p-3">
                <h6 class="fw-bold mb-1 text-truncate"><a href="/product/${rp.id}" class="text-dark text-decoration-none">${rp.title}</a></h6>
                <div class="product-price small">${PatuhiApp.formatPrice(rp.price)}</div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  } catch (err) {
    console.error('Lỗi chi tiết:', err);
  }
}

function renderPromotionExpiry(product, isOwner) {
  const existing = document.getElementById('promotion-expiry');
  if (existing) existing.remove();
  if (!isOwner) return;
  const now = Date.now();
  const promotions = [
    ['VIP', product.vip_until],
    ['Nổi bật', product.featured_until]
  ].filter(([, value]) => value && new Date(value).getTime() > now);
  if (!promotions.length) return;
  const rows = promotions.map(([name, end]) => {
    const days = Math.ceil((new Date(end).getTime() - now) / 86400000);
    const urgent = days <= 3;
    return `<span class="promotion-expiry-item${urgent ? ' urgent' : ''}"><i class="bi ${urgent ? 'bi-clock-history' : 'bi-calendar-check'}"></i>${name}: còn ${days} ngày${urgent ? ' · Sắp hết hạn' : ''}</span>`;
  }).join(' ');
  const info = document.createElement('div');
  info.id = 'promotion-expiry';
  info.className = 'd-flex flex-wrap gap-2 mt-2';
  info.setAttribute('aria-label', 'Thời hạn quảng cáo');
  const urgent = promotions.some(([, end]) => Math.ceil((new Date(end).getTime() - now) / 86400000) <= 3);
  info.innerHTML = `<div class="promotion-expiry-card"><div class="promotion-expiry-title"><i class="bi ${urgent ? 'bi-exclamation-triangle-fill' : 'bi-megaphone-fill'}"></i><span>Thông báo</span></div><div class="small mt-1">${urgent ? 'Tin quảng cáo sắp hết hạn, bạn nên gia hạn để tiếp tục được ưu tiên hiển thị.' : 'Theo dõi thời hạn quảng cáo của tin đăng.'}</div><div class="promotion-expiry-items">${rows}</div></div>`;
  document.getElementById('detail-price').insertAdjacentElement('afterend', info);
}

function renderProductStatus(product, canManage) {
  const panel = document.getElementById('detail-status-panel');
  const outOfStock = product.status === 'approved' && product.is_out_of_stock;
  panel.hidden = !canManage && !outOfStock;
  if (panel.hidden) return;

  const statuses = {
    pending: {
      label: 'Chờ duyệt', tone: 'warning', icon: 'bi-hourglass-split',
      message: 'Tin đăng đang chờ quản trị viên xét duyệt và chưa hiển thị công khai.'
    },
    approved: {
      label: 'Đã duyệt', tone: 'success', icon: 'bi-check-circle-fill',
      message: 'Tin đăng đã được duyệt và đang hiển thị công khai.'
    },
    rejected: {
      label: 'Bị từ chối', tone: 'danger', icon: 'bi-x-circle-fill',
      message: 'Tin đăng bị từ chối và hiện không hiển thị công khai.'
    },
    hidden: {
      label: 'Đã ẩn', tone: 'secondary', icon: 'bi-eye-slash',
      message: 'Tin đăng đang được ẩn và không hiển thị công khai.'
    },
    sold: {
      label: 'Đã bán', tone: 'info', icon: 'bi-bag-check',
      message: 'Tin đăng đã được đánh dấu là đã bán.'
    }
  };
  const status = outOfStock ? {
    label: 'Đã hết hàng', tone: 'secondary', icon: 'bi-pause-circle',
    message: 'Người bán đã ngừng nhận đơn cho sản phẩm này. Tin đăng vẫn được giữ lại để bạn xem thông tin.'
  } : statuses[product.status] || {
    label: 'Chưa xác định', tone: 'secondary', icon: 'bi-info-circle',
    message: 'Chưa thể xác định trạng thái bài đăng. Vui lòng tải lại trang.'
  };

  panel.className = `alert alert-${status.tone} mb-3`;
  document.getElementById('detail-status-icon').className = `bi ${status.icon}`;
  document.getElementById('detail-status').textContent = status.label;
  document.getElementById('detail-status-message').textContent = status.message;

  const reason = product.status === 'rejected' ? (product.rejection_reason || '').trim() : '';
  document.getElementById('detail-rejection-reason-row').hidden = !reason;
  document.getElementById('detail-rejection-reason').textContent = reason;
}

function renderProductActions(product, viewer, isOwner) {
  const canOrder = product.status === 'approved' && !product.is_out_of_stock;
  document.getElementById('price-negotiation').hidden = isOwner || !canOrder;
  const actions = document.getElementById('detail-action-buttons');
  if (isOwner) {
    actions.innerHTML = '<a href="/post?edit=' + product.id + '" class="btn btn-warning text-dark fw-bold py-2 rounded-pill"><i class="bi bi-pencil-square me-1"></i> Ch\u1ec9nh s\u1eeda tin \u0111\u0103ng n\u00e0y</a>';
    if (product.status === 'approved') {
      actions.insertAdjacentHTML('beforeend', '<button type="button" class="btn ' + (product.is_out_of_stock ? 'btn-success' : 'btn-outline-secondary') + ' fw-semibold py-2 rounded-pill" onclick="changeProductAvailability(this)"><i class="bi bi-pause-circle me-1"></i>' + (product.is_out_of_stock ? 'M\u1edf b\u00e1n l\u1ea1i' : 'Ng\u1eebng b\u00e1n ? \u0110\u00e3 h\u1ebft h\u00e0ng') + '</button>');
      if (!product.is_out_of_stock) actions.insertAdjacentHTML('beforeend', '<a href="/services?product_id=' + Number(product.id) + '" class="btn btn-outline-warning text-dark fw-semibold py-2 rounded-pill"><i class="bi bi-stars me-1"></i> Qu\u1ea3ng b\u00e1 tin \u0111\u0103ng n\u00e0y</a>');
    }
    return;
  }
  const orderButton = !canOrder
    ? '<button type="button" class="btn btn-secondary fw-bold py-2 rounded-pill" disabled><i class="bi bi-pause-circle me-1"></i>' + (product.is_out_of_stock ? '\u0110\u00e3 h\u1ebft h\u00e0ng' : product.status === 'sold' ? '\u0110\u00e3 b\u00e1n' : 'Ch\u01b0a m\u1edf b\u00e1n') + '</button>'
    : viewer
      ? '<button class="btn btn-success fw-bold py-2 rounded-pill" onclick="openRealOrderModal()"><i class="bi bi-cart-check me-1"></i> \u0110\u1eb7t h\u00e0ng</button>'
      : '<button class="btn btn-warning text-dark fw-bold py-2 rounded-pill" onclick="openVirtualOrderModal()"><i class="bi bi-bag-check me-1"></i> T\u1ea1o \u0111\u01a1n \u0111\u1eb7t (tr\u1ea3i nghi\u1ec7m)</button>';
  actions.innerHTML = '<button class="btn btn-primary fw-bold py-2 rounded-pill" onclick="startChatWithSeller()"><i class="bi bi-chat-dots-fill me-1"></i> Chat v\u1edbi ng\u01b0\u1eddi b\u00e1n</button>' + orderButton;
}

async function changeProductAvailability(button) {
  if (!currentProduct || button?.disabled) return;
  const outOfStock = !currentProduct.is_out_of_stock;
  button.disabled = true;
  try {
    const response = await fetch(`/api/products/${Number(currentProduct.id)}/availability`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ is_out_of_stock: outOfStock })
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || 'Không thể thay đổi tình trạng hàng.');
    currentProduct = { ...currentProduct, ...(json.data?.product || {}), is_out_of_stock: outOfStock };
    renderProductStatus(currentProduct);
    renderProductActions(currentProduct, PatuhiApp.currentUser, true);
    PatuhiApp.showToast(json.message || (outOfStock ? 'Đã ngừng bán sản phẩm.' : 'Đã mở bán lại sản phẩm.'), 'success');
  } catch (error) {
    PatuhiApp.showToast(error.message || 'Không thể thay đổi tình trạng hàng.', 'danger');
  } finally {
    button.disabled = false;
  }
}

async function renderSeller(product) {
  const seller = product.seller || {};
  const name = seller.full_name || seller.username || 'Người bán';
  const initials = document.getElementById('seller-initials');
  initials.textContent = name.trim().split(/\s+/).slice(-2).map(word => Array.from(word)[0]).join('').toUpperCase();
  const avatar = document.getElementById('seller-avatar');
  if (seller.avatar && seller.avatar !== '/uploads/avatars/default.png') {
    avatar.onload = () => { avatar.hidden = false; initials.hidden = true; };
    avatar.onerror = () => { avatar.hidden = true; initials.hidden = false; };
    avatar.src = seller.avatar;
  }
  document.getElementById('seller-name').textContent = name;
  document.getElementById('seller-profile-link').href = `/profile?profile=${seller.id}`;
  const activity = document.getElementById('seller-activity');
  activity.textContent = 'Đang tải hoạt động…';
  sellerPhone = product.phone_contact || seller.phone || 'Chưa cung cấp số';

  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/users/${seller.id}/seller`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Không thể tải người bán');
    const { last_active_at } = (await res.json()).data;
    activity.textContent = last_active_at
      ? `Hoạt động ${PatuhiApp.formatTimeAgo(last_active_at).toLowerCase()}` : 'Chưa có dữ liệu hoạt động';
  } catch (error) {
    activity.textContent = 'Không thể tải hoạt động';
  }
}

function initProductGallery() {
  const expand = document.getElementById('detail-media-expand');
  expand.addEventListener('click', () => ProductImageViewer.open(expand));
  const image = document.getElementById('detail-main-img');
  image.addEventListener('click', () => ProductImageViewer.open(image));
  image.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      ProductImageViewer.open(image);
    }
  });
  document.getElementById('detail-image-prev').addEventListener('click', () => moveProductImage(-1));
  document.getElementById('detail-image-next').addEventListener('click', () => moveProductImage(1));
  document.getElementById('product-gallery').addEventListener('keydown', (event) => {
    if (event.target.closest('video')) return;
    if (productGalleryImages.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    moveProductImage(event.key === 'ArrowRight' ? 1 : -1);
  });
}

function isProductGalleryVideo(url) {
  return /\.(mp4|webm|mov)(?:[?#]|$)/i.test(url || '');
}

function renderProductGallery(product) {
  productGalleryImages = [...(product.images || [])].sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary))).map(image => image.image_url).filter(Boolean);
  if (!productGalleryImages.length) productGalleryImages = ['/images/product-placeholder.svg'];

  const mainImage = document.getElementById('detail-main-img');
  mainImage.alt = product.title || 'Sản phẩm';

  const thumbContainer = document.getElementById('detail-thumbnails');
  thumbContainer.replaceChildren();
  productGalleryImages.forEach((url, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gallery-thumbnail';
    const video = isProductGalleryVideo(url);
    button.setAttribute('aria-label', `Xem ${video ? 'video' : 'ảnh'} ${index + 1}`);
    button.setAttribute('aria-controls', video ? 'detail-main-video' : 'detail-main-img');
    button.addEventListener('click', () => showProductImage(index));

    const image = document.createElement(video ? 'video' : 'img');
    if (video) {
      image.muted = true;
      image.playsInline = true;
      image.preload = 'metadata';
      image.setAttribute('aria-hidden', 'true');
      const badge = document.createElement('span');
      badge.className = 'gallery-video-badge';
      badge.innerHTML = '<i class="bi bi-play-circle-fill" aria-hidden="true"></i>';
      button.append(badge);
    }
    image.src = url;
    image.className = 'thumb-img';
    image.alt = `Ảnh ${index + 1} của ${product.title || 'sản phẩm'}`;
    image.onerror = video ? null : () => {
      image.onerror = null;
      image.src = '/images/product-placeholder.svg';
    };
    button.append(image);
    thumbContainer.append(button);
  });

  const hasMultipleImages = productGalleryImages.length > 1;
  document.getElementById('detail-image-prev').hidden = !hasMultipleImages;
  document.getElementById('detail-image-next').hidden = !hasMultipleImages;
  document.getElementById('detail-image-counter').hidden = !hasMultipleImages;
  showProductImage(0, { animate: false });
}

function showProductImage(index, { animate = true } = {}) {
  const total = productGalleryImages.length;
  if (!total) return;
  const previousIndex = currentProductImageIndex;
  currentProductImageIndex = ((index % total) + total) % total;
  const mainImage = document.getElementById('detail-main-img');
  const mainImageBox = document.getElementById('product-main-image-box');
  const imageUrl = productGalleryImages[currentProductImageIndex];
  const mainVideo = document.getElementById('detail-main-video');
  const video = isProductGalleryVideo(imageUrl);
  mainVideo.pause();
  mainVideo.hidden = !video;
  mainImage.hidden = video;
  if (video) {
    if (mainVideo.getAttribute('src') !== imageUrl) mainVideo.src = imageUrl;
    mainImage.classList.remove('gallery-image-changing');
    mainImageBox.classList.remove('gallery-frame-changing');
  } else {
    mainVideo.removeAttribute('src');
    mainVideo.load();
  }
  const transitionId = ++productGalleryTransitionId;
  const setFallbackOnError = () => {
    mainImage.onerror = null;
    mainImage.classList.remove('gallery-image-changing');
    mainImageBox.classList.remove('gallery-frame-changing');
    mainImage.src = '/images/product-placeholder.svg';
  };

  mainImage.onerror = setFallbackOnError;
  if (video) {
    // Video được phát bằng nút điều khiển trong cùng khung ảnh.
  } else if (!animate || previousIndex === currentProductImageIndex) {
    mainImage.classList.remove('gallery-image-changing');
    mainImageBox.classList.remove('gallery-frame-changing');
    mainImage.src = imageUrl;
  } else {
    mainImage.classList.add('gallery-image-changing');
    mainImageBox.classList.add('gallery-frame-changing');
    const preload = new Image();
    const swapImage = () => {
      if (transitionId !== productGalleryTransitionId) return;
      mainImage.src = imageUrl;
      requestAnimationFrame(() => {
        if (transitionId === productGalleryTransitionId) {
          mainImage.classList.remove('gallery-image-changing');
          mainImageBox.classList.remove('gallery-frame-changing');
        }
      });
    };
    preload.onload = swapImage;
    preload.onerror = swapImage;
    preload.src = imageUrl;
  }
  document.getElementById('detail-image-counter').textContent = `${currentProductImageIndex + 1} / ${total}`;

  const thumbContainer = document.getElementById('detail-thumbnails');
  thumbContainer.querySelectorAll('.gallery-thumbnail').forEach((button, imageIndex) => {
    const active = imageIndex === currentProductImageIndex;
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('.thumb-img').classList.toggle('active', active);
    if (active) {
      const offset = button.getBoundingClientRect().left - thumbContainer.getBoundingClientRect().left;
      const rightOverflow = offset + button.offsetWidth - thumbContainer.clientWidth;
      if (offset < 0 || rightOverflow > 0) {
        thumbContainer.scrollBy({ left: offset < 0 ? offset : rightOverflow, behavior: 'smooth' });
      }
    }
  });
}

function moveProductImage(direction) {
  showProductImage(currentProductImageIndex + direction);
}

function revealPhone() {
  document.getElementById('seller-phone-text').innerText = sellerPhone;
}

// ==========================================
// ĐẶT HÀNG ẢO (KHÔNG CẦN ĐĂNG NHẬP, KHÔNG LƯU DB)
// ==========================================

function resetVirtualOrderState() {
  virtualOrder = null;

  const form = document.getElementById('virtual-order-form');
  if (form) form.reset();

  const quantity = document.getElementById('virtual-order-quantity');
  if (quantity) quantity.value = '1';

  document.getElementById('virtual-order-success')?.classList.add('d-none');
  document.getElementById('virtual-order-summary')?.replaceChildren();

  const modalEl = document.getElementById('virtualOrderModal');
  if (modalEl && typeof bootstrap !== 'undefined') {
    const openModal = bootstrap.Modal.getInstance(modalEl);
    if (openModal) openModal.hide();
  }

  updateVirtualOrderTotal();
}

function updateVirtualOrderTotal() {
  const totalEl = document.getElementById('virtual-order-total');
  if (!totalEl) return;

  const unitPrice = Number(currentProduct?.price) || 0;
  const rawQuantity = parseInt(document.getElementById('virtual-order-quantity')?.value, 10);
  const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
  totalEl.textContent = PatuhiApp.formatPrice(unitPrice * quantity);
}

function openVirtualOrderModal() {
  if (!currentProduct) {
    PatuhiApp.showToast('Thông tin sản phẩm chưa sẵn sàng.', 'warning');
    return;
  }

  const images = currentProduct.images && currentProduct.images.length
    ? currentProduct.images
    : [{ image_url: 'https://placehold.co/80x80?text=Khong+co+anh' }];

  const imageEl = document.getElementById('virtual-order-image');
  if (imageEl) imageEl.src = images[0].image_url;

  const productEl = document.getElementById('virtual-order-product');
  if (productEl) productEl.textContent = currentProduct.title;

  const unitPriceEl = document.getElementById('virtual-order-unit-price');
  if (unitPriceEl) unitPriceEl.textContent = `${PatuhiApp.formatPrice(currentProduct.price)} / sản phẩm`;

  // Mỗi lần mở luôn bắt đầu từ form trống; không đọc localStorage/sessionStorage.
  document.getElementById('virtual-order-form')?.reset();
  const quantityEl = document.getElementById('virtual-order-quantity');
  if (quantityEl) quantityEl.value = '1';
  for (const id of ['virtual-order-name', 'virtual-order-phone', 'virtual-order-address', 'virtual-order-quantity']) {
    document.getElementById(id)?.setCustomValidity('');
  }
  document.getElementById('virtual-order-success')?.classList.add('d-none');
  document.getElementById('virtual-order-summary')?.replaceChildren();
  updateVirtualOrderTotal();

  const modalEl = document.getElementById('virtualOrderModal');
  if (modalEl && typeof bootstrap !== 'undefined') {
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
}

function confirmVirtualOrder(event) {
  event.preventDefault();
  if (!currentProduct) return;

  const nameEl = document.getElementById('virtual-order-name');
  const phoneEl = document.getElementById('virtual-order-phone');
  const addressEl = document.getElementById('virtual-order-address');
  const quantityEl = document.getElementById('virtual-order-quantity');

  const name = nameEl.value.trim();
  const phone = phoneEl.value.trim();
  const address = addressEl.value.trim();
  const note = document.getElementById('virtual-order-note')?.value.trim() || '';
  const quantity = parseInt(quantityEl.value, 10);

  if (!name) {
    nameEl.setCustomValidity('Vui lòng nhập họ tên người nhận.');
    nameEl.reportValidity();
    return;
  }
  if (!phone) {
    phoneEl.setCustomValidity('Vui lòng nhập số điện thoại.');
    phoneEl.reportValidity();
    return;
  }
  if (!address) {
    addressEl.setCustomValidity('Vui lòng nhập địa chỉ nhận hàng.');
    addressEl.reportValidity();
    return;
  }
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
    quantityEl.setCustomValidity('Số lượng phải từ 1 đến 99.');
    quantityEl.reportValidity();
    return;
  }

  const unitPrice = Number(currentProduct.price) || 0;
  const images = currentProduct.images && currentProduct.images.length
    ? currentProduct.images
    : [{ image_url: 'https://placehold.co/120x120?text=Khong+co+anh' }];

  virtualOrder = {
    productTitle: currentProduct.title,
    productImage: images[0].image_url,
    quantity,
    unitPrice,
    total: unitPrice * quantity,
    customerName: name,
    phone,
    address,
    note,
    createdAt: new Date()
  };

  const modalEl = document.getElementById('virtualOrderModal');
  if (modalEl && typeof bootstrap !== 'undefined') {
    const openModal = bootstrap.Modal.getInstance(modalEl);
    if (openModal) openModal.hide();
  }

  renderVirtualOrderResult(virtualOrder);

  // Lưu vào "kho RAM" dùng chung để mục Đơn đặt hiển thị.
  // Không fetch, không localStorage/sessionStorage, không ghi Database.
  if (typeof PatuhiApp !== 'undefined' && typeof PatuhiApp.addTempOrder === 'function') {
    PatuhiApp.addTempOrder(virtualOrder);
  }

  // Dọn form nhưng vẫn giữ panel kết quả hiển thị.
  document.getElementById('virtual-order-form')?.reset();
  if (quantityEl) quantityEl.value = '1';
  updateVirtualOrderTotal();

  PatuhiApp.showToast('Đơn đặt đã được tạo! (chỉ trên trình duyệt, không lưu hệ thống)', 'success');
}

function renderVirtualOrderResult(order) {
  const summary = document.getElementById('virtual-order-summary');
  const successPanel = document.getElementById('virtual-order-success');
  if (!summary || !successPanel) return;

  summary.replaceChildren();
  const addRow = (label, value) => {
    const row = document.createElement('div');
    row.className = 'd-flex justify-content-between gap-3 py-1 border-bottom border-light';
    const labelEl = document.createElement('span');
    labelEl.className = 'text-muted text-nowrap';
    labelEl.textContent = label;
    const valueEl = document.createElement('span');
    valueEl.className = 'fw-semibold text-end text-break';
    valueEl.textContent = value;
    row.append(labelEl, valueEl);
    summary.appendChild(row);
  };

  addRow('Sản phẩm', order.productTitle);
  addRow('Số lượng', String(order.quantity));
  addRow('Đơn giá', PatuhiApp.formatPrice(order.unitPrice));
  addRow('Tổng tiền', PatuhiApp.formatPrice(order.total));
  addRow('Người nhận', order.customerName);
  addRow('Điện thoại', order.phone);
  addRow('Địa chỉ', order.address);
  addRow('Ghi chú', order.note || 'Không có');
  addRow('Thời gian', order.createdAt.toLocaleString('vi-VN'));

  successPanel.classList.remove('d-none');
  successPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ==========================================
// ĐẶT HÀNG THẬT (ĐÃ ĐĂNG NHẬP, LƯU DATABASE)
// ==========================================

function resetRealOrderState() {
  realOrder = null;

  document.getElementById('real-order-form')?.reset();

  const quantityEl = document.getElementById('real-order-quantity');
  if (quantityEl) quantityEl.value = '1';

  document.getElementById('real-order-success')?.classList.add('d-none');
  document.getElementById('real-order-summary')?.replaceChildren();

  const submitBtn = document.getElementById('btn-confirm-real-order');
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i class="bi bi-bag-check me-1"></i>Xác nhận đặt hàng';
  }

  const modalEl = document.getElementById('realOrderModal');
  if (modalEl && typeof bootstrap !== 'undefined') {
    const openModal = bootstrap.Modal.getInstance(modalEl);
    if (openModal) openModal.hide();
  }

  updateRealOrderTotal();
}

function updateRealOrderTotal() {
  const totalEl = document.getElementById('real-order-total');
  if (!totalEl) return;

  const unitPrice = Number(currentProduct?.price) || 0;
  const rawQuantity = parseInt(document.getElementById('real-order-quantity')?.value, 10);
  const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
  totalEl.textContent = PatuhiApp.formatPrice(unitPrice * quantity);
}

async function openRealOrderModal() {
  if (!currentProduct) {
    PatuhiApp.showToast('Thông tin sản phẩm chưa sẵn sàng.', 'warning');
    return;
  }

  const user = await PatuhiApp.checkAuth();
  if (!user) {
    PatuhiApp.showToast('Vui lòng đăng nhập để đặt hàng.', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1000);
    return;
  }

  if (currentProduct.is_owner) {
    PatuhiApp.showToast('Bạn không thể đặt hàng tin đăng của chính mình.', 'danger');
    return;
  }
  if (currentProduct.status !== 'approved') {
    PatuhiApp.showToast('Sản phẩm hiện không được phép đặt hàng.', 'danger');
    return;
  }

  const images = currentProduct.images && currentProduct.images.length
    ? currentProduct.images
    : [{ image_url: 'https://placehold.co/80x80?text=Khong+co+anh' }];

  const imageEl = document.getElementById('real-order-image');
  if (imageEl) imageEl.src = images[0].image_url;

  const productEl = document.getElementById('real-order-product');
  if (productEl) productEl.textContent = currentProduct.title;

  const unitPriceEl = document.getElementById('real-order-unit-price');
  if (unitPriceEl) unitPriceEl.textContent = `${PatuhiApp.formatPrice(currentProduct.price)} / sản phẩm`;

  const form = document.getElementById('real-order-form');
  if (form) form.reset();

  const nameEl = document.getElementById('real-order-name');
  if (nameEl) nameEl.value = user.full_name || user.username || '';

  const phoneEl = document.getElementById('real-order-phone');
  if (phoneEl) phoneEl.value = user.phone || '';

  const quantityEl = document.getElementById('real-order-quantity');
  if (quantityEl) quantityEl.value = '1';

  for (const id of ['real-order-name', 'real-order-phone', 'real-order-address', 'real-order-quantity']) {
    document.getElementById(id)?.setCustomValidity('');
  }

  document.getElementById('real-order-success')?.classList.add('d-none');
  document.getElementById('real-order-summary')?.replaceChildren();
  updateRealOrderTotal();

  const modalEl = document.getElementById('realOrderModal');
  if (modalEl && typeof bootstrap !== 'undefined') {
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
}

async function confirmRealOrder(event) {
  event.preventDefault();
  if (!currentProduct) return;

  const nameEl = document.getElementById('real-order-name');
  const phoneEl = document.getElementById('real-order-phone');
  const addressEl = document.getElementById('real-order-address');
  const quantityEl = document.getElementById('real-order-quantity');

  const receiverName = nameEl.value.trim();
  const receiverPhone = phoneEl.value.trim();
  const shippingAddress = addressEl.value.trim();
  const note = document.getElementById('real-order-note')?.value.trim() || '';
  const quantity = parseInt(quantityEl.value, 10);

  if (!receiverName) {
    nameEl.setCustomValidity('Vui lòng nhập họ tên người nhận.');
    nameEl.reportValidity();
    return;
  }
  if (!/^0\d{9}$/.test(receiverPhone)) {
    phoneEl.setCustomValidity('Số điện thoại phải bắt đầu bằng 0 và có đúng 10 chữ số.');
    phoneEl.reportValidity();
    return;
  }
  if (!shippingAddress) {
    addressEl.setCustomValidity('Vui lòng nhập địa chỉ giao hàng.');
    addressEl.reportValidity();
    return;
  }
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
    quantityEl.setCustomValidity('Số lượng phải từ 1 đến 99.');
    quantityEl.reportValidity();
    return;
  }

  const submitBtn = document.getElementById('btn-confirm-real-order');
  const originalHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang gửi đơn...';
  }

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      // Không gửi price/total lên server; backend tự lấy giá từ Database.
      body: JSON.stringify({
        product_id: currentProduct.id,
        quantity,
        receiver_name: receiverName,
        receiver_phone: receiverPhone,
        shipping_address: shippingAddress,
        note
      })
    });

    let json = {};
    try {
      json = await res.json();
    } catch (_) {
      json = {};
    }

    if (!res.ok) {
      PatuhiApp.showToast(json.message || 'Đặt hàng thất bại. Vui lòng thử lại.', 'danger');
      return;
    }

    realOrder = json.data.order;

    const modalEl = document.getElementById('realOrderModal');
    if (modalEl && typeof bootstrap !== 'undefined') {
      const openModal = bootstrap.Modal.getInstance(modalEl);
      if (openModal) openModal.hide();
    }

    renderRealOrderResult(realOrder);
    document.getElementById('real-order-form')?.reset();
    if (quantityEl) quantityEl.value = '1';
    updateRealOrderTotal();

    PatuhiApp.showToast(json.message || 'Đặt hàng thành công!', 'success');
  } catch (error) {
    PatuhiApp.showToast('Lỗi kết nối khi đặt hàng. Vui lòng thử lại.', 'danger');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  }
}

function renderRealOrderResult(order) {
  const summary = document.getElementById('real-order-summary');
  const successPanel = document.getElementById('real-order-success');
  if (!summary || !successPanel) return;

  summary.replaceChildren();
  const addRow = (label, value) => {
    const row = document.createElement('div');
    row.className = 'd-flex justify-content-between gap-3 py-1 border-bottom border-light';
    const labelEl = document.createElement('span');
    labelEl.className = 'text-muted text-nowrap';
    labelEl.textContent = label;
    const valueEl = document.createElement('span');
    valueEl.className = 'fw-semibold text-end text-break';
    valueEl.textContent = value;
    row.append(labelEl, valueEl);
    summary.appendChild(row);
  };

  addRow('Mã đơn hàng', order.order_code || '');
  addRow('Sản phẩm', order.product_title || '');
  addRow('Số lượng', String(order.quantity || 0));
  addRow('Đơn giá', PatuhiApp.formatPrice(order.unit_price));
  addRow('Tổng tiền', PatuhiApp.formatPrice(order.total_amount));
  addRow('Người nhận', order.receiver_name || '');
  addRow('Điện thoại', order.receiver_phone || '');
  addRow('Địa chỉ', order.shipping_address || '');
  addRow('Ghi chú', order.note || 'Không có');
  addRow('Trạng thái', PatuhiApp.orderStatusLabel(order.status));
  addRow('Ngày đặt', order.created_at ? new Date(order.created_at).toLocaleString('vi-VN') : '');

  successPanel.classList.remove('d-none');
  successPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function updateFavoriteButton(isFav) {
  const btn = document.getElementById('btn-favorite-detail');
  if (isFav) {
    btn.className = 'btn btn-danger btn-sm rounded-pill px-3';
    btn.innerHTML = '<i class="bi bi-heart-fill me-1"></i> Đã lưu';
  } else {
    btn.className = 'btn btn-outline-danger btn-sm rounded-pill px-3';
    btn.innerHTML = '<i class="bi bi-heart me-1"></i> Lưu tin';
  }
}

async function handleDetailFavorite() {
  if (!currentProduct) return;
  if (!PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để lưu tin yêu thích!', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1200);
    return;
  }

  const isFav = currentProduct.is_favorited;
  const method = isFav ? 'DELETE' : 'POST';

  try {
    const res = await fetch(`/api/favorites/${currentProduct.id}`, {
      method,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      }
    });
    const json = await res.json();
    if (res.ok) {
      currentProduct.is_favorited = !isFav;
      updateFavoriteButton(currentProduct.is_favorited);
      PatuhiApp.showToast(json.message, 'success');
    } else {
      PatuhiApp.showToast(json.message, 'danger');
    }
  } catch (e) {
    PatuhiApp.showToast('Lỗi mạng kết nối.', 'danger');
  }
}

async function startChatWithSeller() {
  if (!PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để gửi tin nhắn cho người bán!', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1200);
    return;
  }

  try {
    const res = await fetch('/api/chat/conversations', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ productId: currentProduct.id })
    });
    const json = await res.json();
    if (res.ok) {
      window.location.href = `/chat?conversationId=${json.data.conversationId}`;
    } else {
      PatuhiApp.showToast(json.message, 'danger');
    }
  } catch (e) {
    PatuhiApp.showToast('Không thể mở cuộc trò chuyện lúc này.', 'danger');
  }
}

function openPriceOfferModal() {
  if (!PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để thương lượng giá!', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1000);
    return;
  }

  document.getElementById('offer-listed-price').textContent = PatuhiApp.formatPrice(currentProduct.price);
  const amountInput = document.getElementById('price-offer-amount');
  amountInput.value = '';
  amountInput.max = Math.floor(Number(currentProduct.price));
  bootstrap.Modal.getOrCreateInstance(document.getElementById('priceOfferModal')).show();
}

async function submitPriceOffer(event) {
  event.preventDefault();
  if (!currentProduct || !PatuhiApp.currentUser) return;

  const amountInput = document.getElementById('price-offer-amount');
  const amount = Number(amountInput.value);
  const listedPrice = Number(currentProduct.price);
  if (!Number.isFinite(amount) || amount < 1000 || amount >= listedPrice) {
    amountInput.setCustomValidity('Giá đề nghị phải thấp hơn giá niêm yết.');
    amountInput.reportValidity();
    return;
  }
  amountInput.setCustomValidity('');

  const submitButton = document.getElementById('btn-send-price-offer');
  submitButton.disabled = true;
  try {
    const headers = {
      'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
      'Content-Type': 'application/json'
    };
    const conversationRes = await fetch('/api/chat/conversations', {
      method: 'POST',
      headers,
      body: JSON.stringify({ productId: currentProduct.id })
    });
    const conversationJson = await conversationRes.json();
    if (!conversationRes.ok) {
      PatuhiApp.showToast(conversationJson.message || 'Không thể mở cuộc trò chuyện.', 'danger');
      return;
    }

    const content = `Đề nghị giá ${PatuhiApp.formatPrice(amount)} cho sản phẩm "${currentProduct.title}" (giá niêm yết ${PatuhiApp.formatPrice(listedPrice)}).`;
    const messageRes = await fetch(`/api/chat/conversations/${conversationJson.data.conversationId}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ content })
    });
    const messageJson = await messageRes.json();
    if (!messageRes.ok) {
      PatuhiApp.showToast(messageJson.message || 'Không gửi được đề nghị giá.', 'danger');
      return;
    }

    bootstrap.Modal.getInstance(document.getElementById('priceOfferModal'))?.hide();
    window.location.href = `/chat?conversationId=${conversationJson.data.conversationId}`;
  } catch (error) {
    PatuhiApp.showToast('Lỗi kết nối khi gửi đề nghị giá.', 'danger');
  } finally {
    submitButton.disabled = false;
  }
}

async function submitReport(event) {
  event.preventDefault();
  if (currentProduct?.is_owner || (PatuhiApp.currentUser && Number(PatuhiApp.currentUser.id) === Number(currentProduct?.user_id))) {
    PatuhiApp.showToast('Bạn không thể báo cáo tin đăng của chính mình.', 'warning');
    return;
  }
  if (!PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để gửi báo cáo vi phạm!', 'warning');
    return;
  }

  const reason = document.querySelector('input[name="reportReason"]:checked')?.value;
  const description = document.getElementById('report-description').value;

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product_id: currentProduct.id,
        reason,
        description
      })
    });
    const json = await res.json();
    if (res.ok) {
      PatuhiApp.showToast(json.message, 'success');
      const modal = bootstrap.Modal.getInstance(document.getElementById('reportModal'));
      if (modal) modal.hide();
      document.getElementById('report-form').reset();
    } else {
      PatuhiApp.showToast(json.message, 'danger');
    }
  } catch (e) {
    PatuhiApp.showToast('Lỗi khi gửi báo cáo.', 'danger');
  }
}
// ==========================================
// BÌNH LUẬN SẢN PHẨM (chỉ hiển thị bình luận đã được Admin duyệt)
// ==========================================

function setCommentAvatar(imageElement, name) {
  imageElement.onerror = function () {
    this.onerror = null;
    this.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'U')}&background=ff8800&color=fff`;
  };
}

function buildCommentElement(comment, isReply = false) {
  const user = comment.user || {};
  const displayName = user.full_name || user.username || 'Người dùng';

  const item = document.createElement('div');
  item.className = `comment-item${isReply ? ' comment-reply-item' : ''}`;
  item.id = `product-comment-${comment.id}`;

  const header = document.createElement('div');
  header.className = 'd-flex align-items-center gap-2 mb-2';

  const avatar = document.createElement('img');
  avatar.className = 'rounded-circle comment-avatar';
  avatar.width = 42;
  avatar.height = 42;
  avatar.alt = 'Avatar người bình luận';
  avatar.src = user.avatar || '/uploads/avatars/default.png';
  setCommentAvatar(avatar, displayName);

  const info = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'fw-semibold small text-break';
  name.textContent = displayName;
  if (user.id != null && Number(user.id) === Number(currentProduct?.user_id)) {
    const badge = document.createElement('span');
    badge.className = 'badge bg-warning-subtle text-warning-emphasis ms-2';
    badge.textContent = 'Người bán';
    name.appendChild(badge);
  }
  const time = document.createElement('div');
  time.className = 'text-muted small';
  time.textContent = PatuhiApp.formatTimeAgo(comment.created_at || comment.createdAt);
  info.append(name, time);
  if (comment.rating) {
    const rating = document.createElement('div');
    rating.className = 'text-warning-emphasis small';
    rating.textContent = `★ ${comment.rating}/5`;
    info.append(rating);
  }

  header.append(avatar, info);
  item.appendChild(header);

  const content = document.createElement('div');
  content.className = 'comment-content text-secondary';
  content.textContent = comment.content || '';
  item.appendChild(content);

  if (!isReply) {
    appendCommentReplyForm(item, comment, displayName);
    const replies = comment.replies || [];
    if (replies.length) {
      const replyList = document.createElement('div');
      replyList.className = 'comment-replies';
      replyList.setAttribute('role', 'group');
      replyList.setAttribute('aria-label', `Câu trả lời cho bình luận của ${displayName}`);
      const replyCount = document.createElement('div');
      replyCount.className = 'small text-muted mb-2';
      replyCount.textContent = `${replies.length} trả lời`;
      replyList.appendChild(replyCount);
      replies.forEach(reply => replyList.appendChild(buildCommentElement(reply, true)));
      item.appendChild(replyList);
    }
  }

  return item;
}

function appendCommentReplyForm(item, comment, displayName) {
  const replyButton = document.createElement('button');
  replyButton.type = 'button';
  replyButton.className = 'btn btn-link btn-sm text-decoration-none px-0 mt-2';
  replyButton.innerHTML = '<i class="bi bi-reply me-1" aria-hidden="true"></i>Trả lời';
  replyButton.setAttribute('aria-label', `Trả lời bình luận của ${displayName}`);
  item.appendChild(replyButton);

  const status = document.createElement('div');
  status.className = 'comment-reply-status mt-2';
  status.setAttribute('role', 'status');
  item.appendChild(status);

  const form = document.getElementById('comment-reply-template').content.firstElementChild.cloneNode(true);
  form.id = `comment-reply-form-${comment.id}`;
  const input = form.querySelector('textarea');
  input.id = `comment-reply-content-${comment.id}`;
  const label = form.querySelector('[data-reply-label]');
  label.htmlFor = input.id;
  label.textContent = `Trả lời ${displayName}`;
  const note = form.querySelector('[data-reply-note]');
  note.id = `comment-reply-note-${comment.id}`;
  input.setAttribute('aria-describedby', note.id);
  replyButton.setAttribute('aria-controls', form.id);
  replyButton.setAttribute('aria-expanded', 'false');

  const closeForm = () => {
    form.hidden = true;
    replyButton.setAttribute('aria-expanded', 'false');
    replyButton.focus();
  };
  replyButton.addEventListener('click', () => {
    if (!PatuhiApp.currentUser) {
      window.location.href = `/login?redirect=${encodeURIComponent(`${window.location.pathname}#product-comments`)}`;
      return;
    }
    if (!form.hidden) {
      closeForm();
      return;
    }
    form.hidden = false;
    replyButton.setAttribute('aria-expanded', 'true');
    input.focus();
  });
  form.querySelector('[data-reply-cancel]').addEventListener('click', closeForm);
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    form.querySelector('[data-reply-counter]').textContent = `${input.value.length}/1000`;
  });
  form.addEventListener('submit', event => submitCommentReply(event, comment.id, status, closeForm));
  item.appendChild(form);
}

async function submitCommentReply(event, parentId, status, closeForm) {
  event.preventDefault();
  if (!commentProductId || !PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để trả lời bình luận.', 'warning');
    return;
  }

  const form = event.currentTarget;
  const input = form.querySelector('textarea');
  const content = input.value.trim();
  if (!content || content.length > 1000) {
    input.setCustomValidity(!content ? 'Vui lòng nhập nội dung trả lời.' : 'Nội dung trả lời tối đa 1000 ký tự.');
    input.reportValidity();
    return;
  }
  input.setCustomValidity('');

  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton.disabled) return;
  submitButton.disabled = true;
  input.disabled = true;
  form.setAttribute('aria-busy', 'true');

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(commentProductId)}/comments`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content, parent_id: parentId })
    });
    const json = await res.json();
    if (!res.ok) {
      PatuhiApp.showToast(json.message || 'Không thể gửi câu trả lời.', 'danger');
      return;
    }

    form.reset();
    form.querySelector('[data-reply-counter]').textContent = '0/1000';
    status.textContent = json.message || 'Câu trả lời đã được gửi và đang chờ quản trị viên xét duyệt.';
    closeForm();
    PatuhiApp.showToast(status.textContent, 'success');
  } catch (error) {
    PatuhiApp.showToast('Lỗi kết nối khi gửi câu trả lời.', 'danger');
  } finally {
    submitButton.disabled = false;
    input.disabled = false;
    form.setAttribute('aria-busy', 'false');
  }
}

function isCommentProductOwner() {
  const user = PatuhiApp.currentUser;
  return Boolean(user && currentProduct && (currentProduct.is_owner || Number(user.id) === Number(currentProduct.user_id)));
}

function renderCommentAuth() {
  const user = PatuhiApp.currentUser;
  const form = document.getElementById('comment-form');
  const guest = document.getElementById('comment-guest');
  const isOwner = isCommentProductOwner();

  form.classList.toggle('d-none', !user || isOwner);
  guest.classList.toggle('d-none', Boolean(user));
  document.getElementById('comment-owner').classList.toggle('d-none', !isOwner);
  document.getElementById('comment-content').disabled = isOwner;
  document.getElementById('comment-submit').disabled = isOwner;
  document.getElementById('comment-rating-row').hidden = isOwner || currentProduct?.status !== 'approved';
  document.getElementById('comment-empty').textContent = isOwner
    ? 'Chưa có bình luận nào cho tin đăng của bạn.'
    : 'Chưa có bình luận nào cho sản phẩm này. Hãy là người đầu tiên chia sẻ cảm nhận!';
  if (isOwner) return;

  if (user) {
    const avatar = document.getElementById('comment-avatar');
    avatar.src = user.avatar || '/uploads/avatars/default.png';
    setCommentAvatar(avatar, user.full_name || user.username);
    document.getElementById('comment-user-name').textContent = user.full_name || user.username || '';
  } else {
    document.getElementById('comment-login-link').href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
  }
}

function renderCommentRating(value) {
  const ratingInput = document.getElementById('comment-rating');
  const rating = Number(value);
  const selectedRating = Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0;
  ratingInput.value = selectedRating ? String(selectedRating) : '';

  const stars = [...document.querySelectorAll('#comment-rating-stars [data-rating]')];
  stars.forEach((star, index) => {
    const starRating = Number(star.dataset.rating);
    const active = starRating <= selectedRating;
    star.setAttribute('aria-checked', String(starRating === selectedRating));
    star.tabIndex = selectedRating ? (starRating === selectedRating ? 0 : -1) : (index === 0 ? 0 : -1);
    star.classList.toggle('is-active', active);
    star.querySelector('i').className = `bi ${active ? 'bi-star-fill' : 'bi-star'}`;
  });

  const valueLabel = document.getElementById('comment-rating-value');
  valueLabel.textContent = selectedRating ? `${selectedRating}/5 sao` : 'Chưa chọn';
  document.getElementById('comment-rating-clear').classList.toggle('d-none', !selectedRating);
}

function bindCommentRating() {
  const group = document.getElementById('comment-rating-stars');
  if (group.dataset.bound === 'true') return;
  group.dataset.bound = 'true';

  group.addEventListener('click', (event) => {
    const star = event.target.closest('[data-rating]');
    if (star) renderCommentRating(star.dataset.rating);
  });
  group.addEventListener('pointerover', (event) => {
    const hoveredStar = event.target.closest('[data-rating]');
    if (!hoveredStar) return;
    const hoveredRating = Number(hoveredStar.dataset.rating);
    group.querySelectorAll('[data-rating]').forEach((star) => {
      const active = Number(star.dataset.rating) <= hoveredRating;
      star.classList.toggle('is-active', active);
      star.querySelector('i').className = `bi ${active ? 'bi-star-fill' : 'bi-star'}`;
    });
  });
  group.addEventListener('pointerleave', () => renderCommentRating(document.getElementById('comment-rating').value));
  group.addEventListener('keydown', (event) => {
    const currentStar = event.target.closest('[data-rating]');
    if (!currentStar) return;
    const currentRating = Number(currentStar.dataset.rating);
    const nextRating = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? Math.min(5, currentRating + 1)
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? Math.max(1, currentRating - 1)
        : event.key === 'Home' ? 1
          : event.key === 'End' ? 5 : null;
    if (!nextRating) return;
    event.preventDefault();
    renderCommentRating(nextRating);
    group.querySelector(`[data-rating="${nextRating}"]`).focus();
  });
  document.getElementById('comment-rating-clear').addEventListener('click', () => renderCommentRating(''));
  renderCommentRating(document.getElementById('comment-rating').value);
}

async function loadComments(productId) {
  const list = document.getElementById('comment-list');
  const empty = document.getElementById('comment-empty');

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(productId)}/comments`, {
      headers: { 'Authorization': `Bearer ${localStorage.getItem('token') || ''}` }
    });
    const json = await res.json();
    if (!res.ok) {
      list.textContent = 'Không thể tải bình luận lúc này.';
      document.getElementById('comment-total').textContent = '0 bình luận';
      return;
    }

    const { comments = [], total = 0 } = json.data || {};
    const replyTotal = comments.reduce((count, comment) => count + (comment.replies || []).length, 0);
    document.getElementById('comment-total').textContent = `${total} bình luận${replyTotal ? ` · ${replyTotal} trả lời` : ''}`;
    list.replaceChildren();
    comments.forEach(comment => list.appendChild(buildCommentElement(comment)));
    empty.classList.toggle('d-none', comments.length > 0);
  } catch (e) {
    list.textContent = 'Không thể tải bình luận lúc này.';
  }
}

async function initComments(productId) {
  // main.js cũng gọi checkAuth(); gọi lại ở đây để đảm bảo có trạng thái đăng nhập
  // trước khi quyết định hiển thị form hay thông báo yêu cầu đăng nhập.
  await PatuhiApp.checkAuth();
  commentProductId = productId;
  renderCommentAuth();
  bindCommentRating();

  const input = document.getElementById('comment-content');
  input.addEventListener('input', () => {
    document.getElementById('comment-counter').textContent = `${input.value.length}/1000`;
    input.setCustomValidity('');
  });

  await loadComments(productId);
  if (window.location.hash === '#product-comments') {
    document.getElementById('product-comments').scrollIntoView({ block: 'start' });
  }
}

async function submitComment(event) {
  event.preventDefault();
  if (!commentProductId || !PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để bình luận sản phẩm.', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1200);
    return;
  }

  if (isCommentProductOwner()) {
    renderCommentAuth();
    PatuhiApp.showToast('Bạn không thể bình luận hoặc đánh giá tin đăng của mình.', 'warning');
    return;
  }

  const input = document.getElementById('comment-content');
  const content = input.value.trim();
  if (!content) {
    input.setCustomValidity('Vui lòng nhập nội dung bình luận.');
    input.reportValidity();
    return;
  }
  input.setCustomValidity('');

  const submitButton = document.getElementById('comment-submit');
  const ratingInput = document.getElementById('comment-rating');
  const rating = document.getElementById('comment-rating-row').hidden || !ratingInput.value
    ? null : Number(ratingInput.value);
  submitButton.disabled = true;

  // Nếu đến từ ô "Đánh giá" trong đơn mua, gắn order_id để hệ thống đánh dấu
  // đơn đó đã có đánh giá. Bình luận thường vẫn giữ luồng cũ (không có order_id).
  const linkedOrderId = parseInt(new URLSearchParams(window.location.search).get('order_id'), 10);
  const payload = { content, rating };
  if (rating && Number.isInteger(linkedOrderId) && linkedOrderId > 0) {
    payload.order_id = linkedOrderId;
  }

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(commentProductId)}/comments`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const json = await res.json();

    if (res.ok) {
      input.value = '';
      renderCommentRating('');
      document.getElementById('comment-counter').textContent = '0/1000';
      // Không thêm bình luận vào danh sách: bình luận chỉ công khai sau khi Admin duyệt.
      PatuhiApp.showToast(
        json.message || 'Bình luận của bạn đã được gửi thành công và đang chờ quản trị viên xét duyệt.',
        'success'
      );
    } else {
      PatuhiApp.showToast(json.message || 'Không thể gửi bình luận.', 'danger');
    }
  } catch (e) {
    PatuhiApp.showToast('Lỗi kết nối khi gửi bình luận.', 'danger');
  } finally {
    submitButton.disabled = false;
  }
}
