let promotionServices = [];
let activePromotionPurchases = [];
let serviceUser = null;
let serviceProducts = [];
let promotionPurchases = [];
let promotionPayment = null;
let checkoutPurchase = null;
let creatingServicePurchase = false;
let confirmingServicePayment = false;
let promotionHistoryRequest = 0;
let requestedPromotionProductId = new URLSearchParams(location.search).get('product_id') || '';
const serviceMoney = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const serviceStatus = { pending: ['Chờ thanh toán', 'warning'], approved: ['Đã xác nhận', 'success'], rejected: ['Từ chối', 'danger'] };
const listingComparisonFeatures = [
  { label: 'Đăng tin bán hàng', includedIn: ['free', 'bump_listing', 'featured_listing', 'vip_listing'] },
  { label: 'Tăng khả năng hiển thị', includedIn: ['bump_listing', 'featured_listing', 'vip_listing'] },
  { label: 'Gắn nhãn quảng cáo trên tin', includedIn: ['featured_listing', 'vip_listing'] },
  { label: 'Duy trì ưu tiên trong thời hạn gói', includedIn: ['featured_listing', 'vip_listing'] },
  { label: 'Gắn nhãn VIP', includedIn: ['vip_listing'] },
  { label: 'Ưu tiên trước cả tin Nổi bật', includedIn: ['vip_listing'] }
];

document.addEventListener('DOMContentLoaded', async () => {
  serviceUser = await PatuhiApp.checkAuth();
  renderActiveServices('loading');
  await loadPromotionCatalog();
  if (serviceUser) {
    await Promise.all([loadSellerProducts(), loadPromotionPurchases()]);
  } else {
    document.getElementById('promotion-product-select').disabled = true;
    document.getElementById('promotion-login-hint').classList.remove('d-none');
  }
  document.getElementById('service-form').addEventListener('submit', submitServiceRequest);
  document.getElementById('service-quantity').addEventListener('input', updateServiceTotal);
  document.getElementById('refresh-purchases').addEventListener('click', () => {
    if (!creatingServicePurchase && !confirmingServicePayment) loadPromotionPurchases();
  });
  document.getElementById('promotion-product-select').addEventListener('change', updateSelectedProductSummary);
  document.getElementById('purchase-history').addEventListener('click', event => {
    const button = event.target.closest('[data-pay-purchase]');
    if (!button || confirmingServicePayment || creatingServicePurchase) return;
    const purchase = promotionPurchases.find(item => String(item.id) === button.dataset.payPurchase);
    if (purchase) openPaymentCheckout(purchase);
  });
  document.getElementById('payment-section').addEventListener('click', event => {
    const copyButton = event.target.closest('[data-copy-payment]');
    if (copyButton) { copyPaymentValue(copyButton.dataset.copyPayment); return; }
    if (event.target.closest('[data-confirm-payment]')) { confirmServicePayment(); return; }
    if (event.target.closest('[data-close-payment]') && !confirmingServicePayment) {
      checkoutPurchase = null;
      document.getElementById('payment-section').classList.add('d-none');
      document.getElementById('services-grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

function serviceEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function serviceDisplayName(service) {
  return service.packageName ? `Gói ${service.packageName} · ${service.name}` : (service.name || service.code);
}

async function loadPromotionCatalog() {
  const grid = document.getElementById('services-grid');
  try {
    const response = await fetch('/api/promotions/services');
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || 'Không tải được dịch vụ.');
    promotionServices = json.data.services || [];
    promotionPayment = json.data.payment || null;
    renderPromotionCatalog(json.data.freeListing);
  } catch (error) {
    grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">${serviceEscape(error.message)}</div></div>`;
  }
}

function renderPromotionCatalog(free = { name: 'Đăng tin thông thường', description: 'Đăng tin cơ bản miễn phí.' }) {
  const grid = document.getElementById('services-grid');
  if (!grid) return;
  const packages = promotionServices.filter(service => service.packageGroup === 'listing' || service.requiresProduct);
  const extras = promotionServices.filter(service => !packages.includes(service));
  grid.innerHTML = `
    <div class="d-flex flex-wrap gap-3 small mb-3" aria-label="Chú thích so sánh quyền lợi">
      <span><i class="bi bi-check-circle-fill text-success me-1" aria-hidden="true"></i>Có trong gói</span>
      <span><i class="bi bi-x-circle text-danger me-1" aria-hidden="true"></i>Không bao gồm</span>
    </div>
    <div class="row row-cols-1 row-cols-md-2 row-cols-xl-4 g-3" data-service-group="listing">
      ${renderFreeListingCard(free)}
      ${packages.map(service => renderPromotionServiceCard(service, true)).join('')}
    </div>
    <p class="small text-muted mt-3 mb-0"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Ưu tiên hiển thị áp dụng trong danh sách tin mới nhất. Basic đẩy tin một lượt; Pro và Pro Max (VIP) duy trì ưu tiên trong thời hạn đã chọn.</p>
    ${extras.length ? `<section class="mt-5" aria-labelledby="extra-services-heading">
      <h2 class="h4 fw-bold mb-2" id="extra-services-heading">Dịch vụ bổ sung</h2>
      <p class="small text-muted mb-3">Huy hiệu cho hồ sơ người bán, gian hàng và banner trang chủ.</p>
      <div class="row row-cols-1 row-cols-md-3 g-3" data-service-group="extra">${extras.map(service => renderPromotionServiceCard(service)).join('')}</div>
    </section>` : ''}`;
  grid.querySelectorAll('[data-service-card]').forEach(card => card.addEventListener('click', event => {
    if (event.target.closest('[data-service-continue]')) {
      event.preventDefault();
      document.getElementById('purchase-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    selectPromotionService(card.dataset.serviceCard);
  }));
  updateSelectedServiceCards();
}

function renderListingPackageFeatures(code) {
  return `<ul class="package-features list-unstyled small border-top pt-3 mb-4 flex-grow-1">${listingComparisonFeatures.map(feature => {
    const included = feature.includedIn.includes(code);
    return `<li class="${included ? 'is-included' : 'is-unavailable'}"><i class="bi ${included ? 'bi-check-circle-fill' : 'bi-x-circle'}" aria-hidden="true"></i><span><span class="visually-hidden">${included ? 'Có trong gói' : 'Không bao gồm'}: </span>${serviceEscape(feature.label)}</span></li>`;
  }).join('')}</ul>`;
}

function renderFreeListingCard(free) {
  return `<div class="col"><article class="card service-card package-card shadow-sm rounded-4 h-100" data-package-code="free"><div class="card-body p-4 d-flex flex-column">
    <div class="package-card-header d-flex align-items-start mb-3"><span class="service-icon"><i class="bi bi-tag-fill" aria-hidden="true"></i></span></div>
    <h3 class="package-tier fw-bold mb-1">Free</h3>
    <p class="small fw-semibold text-muted mb-3">${serviceEscape(free.name)}</p>
    <p class="text-muted small package-description">${serviceEscape(free.description)} Phù hợp khi bắt đầu bán hàng, hiển thị theo thứ tự thông thường.</p>
    <div class="service-price package-price mb-3">${serviceMoney.format(0)}<span class="text-muted fw-normal fs-6"> / tin</span></div>
    ${renderListingPackageFeatures('free')}
    <div class="mt-auto"><a href="/post" class="btn btn-outline-secondary fw-semibold rounded-pill w-100">Đăng tin miễn phí</a><div class="service-continue" aria-hidden="true"></div></div>
  </div></article></div>`;
}

function renderPromotionServiceCard(service, isPackage = false) {
  const active = isServiceCurrentlyActive(service.code);
  const isVip = isPackage && service.code === 'vip_listing';
  const label = isPackage ? `Chọn gói ${service.packageName || service.name}` : 'Chọn dịch vụ';
  return `<div class="col"><article class="card service-card shadow-sm rounded-4 h-100 ${isPackage ? 'package-card' : ''} ${service.recommended ? 'package-recommended' : ''} ${isVip ? 'package-vip' : ''} ${active ? 'active-service-card' : ''}" data-service-card="${serviceEscape(service.code)}"><div class="card-body p-4 d-flex flex-column">
    <div class="${isPackage ? 'package-card-header' : ''} d-flex align-items-start justify-content-between gap-2 mb-3">
      <span class="service-icon"><i class="bi ${serviceEscape(service.icon)}" aria-hidden="true"></i></span>
      <div class="d-flex flex-column align-items-end gap-2">
        ${service.recommended ? '<span class="badge rounded-pill text-bg-warning package-recommendation">Đề xuất</span>' : ''}
        ${isVip ? '<span class="badge rounded-pill package-vip-badge">Đầy đủ quyền lợi</span>' : ''}
        ${active ? '<span class="badge text-bg-success rounded-pill"><i class="bi bi-check-circle me-1" aria-hidden="true"></i>Đang sử dụng</span>' : ''}
      </div>
    </div>
    <h3 class="${isPackage ? 'package-tier' : 'h5'} fw-bold mb-1">${serviceEscape(isPackage ? (service.packageName || service.name) : service.name)}</h3>
    ${isPackage ? `<p class="small fw-semibold text-muted mb-3">${serviceEscape(service.name)}</p>` : ''}
    <p class="text-muted small ${isPackage ? 'package-description' : 'flex-grow-1'}">${serviceEscape(service.packageDescription || service.description)}</p>
    <div class="service-price ${isPackage ? 'package-price' : ''} mb-3">${serviceMoney.format(Number(service.price))}<span class="text-muted fw-normal fs-6"> / ${serviceEscape(service.unit)}</span></div>
    ${isPackage ? renderListingPackageFeatures(service.code) : ''}
    <div class="mt-auto">
      <button class="btn btn-warning text-dark fw-semibold rounded-pill w-100" type="button" data-service-code="${serviceEscape(service.code)}" data-service-label="${serviceEscape(label)}" aria-pressed="false">${serviceEscape(label)}</button>
      <a class="service-continue small fw-semibold text-decoration-none text-dark" href="#purchase-section" data-service-continue>Tiếp tục <i class="bi bi-arrow-right" aria-hidden="true"></i></a>
    </div>
  </div></article></div>`;
}

function updateSelectedServiceCards() {
  const selectedCode = document.getElementById('selected-service-code').value;
  document.getElementById('services-grid').querySelectorAll('[data-service-card]').forEach(card => {
    const selected = card.dataset.serviceCard === selectedCode;
    card.classList.toggle('is-selected', selected);
    const button = card.querySelector('[data-service-code]');
    button.setAttribute('aria-pressed', String(selected));
    if (selected) button.innerHTML = '<i class="bi bi-check-circle-fill me-1" aria-hidden="true"></i>Đã chọn';
    else button.textContent = button.dataset.serviceLabel;
  });
}

async function loadSellerProducts() {
  const productSelect = document.getElementById('promotion-product-select');
  productSelect.disabled = true;
  try {
    const response = await fetch('/api/users/my-listings?limit=100', { headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` } });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || 'Không tải được tin đăng.');
    serviceProducts = (json.data.products || []).filter(product => product.status === 'approved');
    productSelect.innerHTML = serviceProducts.length
      ? `<option value="">-- Chọn tin đăng đã được duyệt --</option>${serviceProducts.map(product => `<option value="${Number(product.id)}">${serviceEscape(product.title)}</option>`).join('')}`
      : '<option value="">Bạn chưa có tin đăng nào được duyệt</option>';
    if (requestedPromotionProductId && serviceProducts.some(product => String(product.id) === requestedPromotionProductId)) {
      productSelect.value = requestedPromotionProductId;
    }
    productSelect.disabled = serviceProducts.length === 0;
  } catch (error) {
    serviceProducts = [];
    productSelect.innerHTML = `<option value="">${serviceEscape(error.message)}</option>`;
  }
  updateSelectedProductSummary();
}

function selectPromotionService(code) {
  if (creatingServicePurchase || confirmingServicePayment) return;
  if (!serviceUser) {
    location.href = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
    return;
  }
  const service = promotionServices.find(item => item.code === code);
  if (!service) return;
  const selectedProductId = document.getElementById('promotion-product-select').value;
  const selectedProduct = serviceProducts.find(product => String(product.id) === selectedProductId);
  if (service.requiresProduct && !selectedProduct) {
    PatuhiApp.showToast('Hãy chọn một tin đăng đã được duyệt ở bước 1 trước nhé.', 'warning');
    document.getElementById('promotion-product-select').focus();
    return;
  }

  checkoutPurchase = null;
  document.getElementById('payment-section').classList.add('d-none');
  document.getElementById('selected-service-code').value = code;
  updateSelectedServiceCards();
  document.getElementById('selected-service-description').textContent = `${serviceDisplayName(service)} · ${serviceMoney.format(Number(service.price))} / ${service.unit}`;
  const productGroup = document.getElementById('service-product-summary-group');
  productGroup.classList.toggle('d-none', !service.requiresProduct);
  document.getElementById('service-product-summary').textContent = selectedProduct?.title || '';

  const quantityGroup = document.getElementById('service-quantity-group');
  quantityGroup.classList.toggle('d-none', service.maxUnits === 1);
  const quantity = document.getElementById('service-quantity');
  quantity.max = service.maxUnits;
  quantity.value = '1';
  document.getElementById('service-quantity-hint').textContent = `Tối đa ${service.maxUnits} ${service.unit}.`;

  const bannerFields = document.getElementById('banner-fields');
  const isBanner = service.code === 'banner_ad';
  bannerFields.classList.toggle('d-none', !isBanner);
  ['campaign-title', 'campaign-image', 'campaign-target'].forEach(id => { document.getElementById(id).required = isBanner; });
  document.getElementById('purchase-section').classList.remove('d-none');
  updateServiceTotal();
}

function updateSelectedProductSummary() {
  const productSelect = document.getElementById('promotion-product-select');
  const selectedProduct = serviceProducts.find(product => String(product.id) === productSelect.value);
  document.getElementById('promotion-listing-section').classList.toggle('is-selected', Boolean(selectedProduct));
  productSelect.classList.toggle('is-selected', Boolean(selectedProduct));
  const service = promotionServices.find(item => item.code === document.getElementById('selected-service-code').value);
  if (!service?.requiresProduct) return;
  document.getElementById('service-product-summary').textContent = selectedProduct?.title || '';
}

function updateServiceTotal() {
  const service = promotionServices.find(item => item.code === document.getElementById('selected-service-code').value);
  if (!service) return;
  const quantityInput = document.getElementById('service-quantity');
  const quantity = Math.min(service.maxUnits, Math.max(1, Number(quantityInput.value) || 1));
  document.getElementById('service-total').textContent = serviceMoney.format(Number(service.price) * quantity);
}

async function submitServiceRequest(event) {
  event.preventDefault();
  if (!serviceUser || creatingServicePurchase) return;
  const service = promotionServices.find(item => item.code === document.getElementById('selected-service-code').value);
  if (!service) return;
  const submit = document.getElementById('service-submit');
  creatingServicePurchase = true;
  submit.disabled = true;
  submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang tạo đơn...';
  const payload = {
    service_code: service.code,
    quantity: Number(document.getElementById('service-quantity').value) || 1
  };
  if (service.requiresProduct) payload.product_id = Number(document.getElementById('promotion-product-select').value);
  if (service.code === 'banner_ad') {
    payload.campaign_title = document.getElementById('campaign-title').value.trim();
    payload.campaign_image_url = document.getElementById('campaign-image').value.trim();
    payload.campaign_target_url = document.getElementById('campaign-target').value.trim();
  }
  try {
    const response = await fetch('/api/promotions/purchases', {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || 'Không tạo được đơn thanh toán.');
    promotionPayment = json.data.payment || promotionPayment;
    document.getElementById('service-form').reset();
    await loadPromotionPurchases();
    openPaymentCheckout(json.data.purchase);
  } catch (error) { PatuhiApp.showToast(error.message, 'danger'); }
  finally {
    creatingServicePurchase = false;
    submit.disabled = false;
    submit.innerHTML = '<i class="bi bi-credit-card me-1" aria-hidden="true"></i>Tiếp tục thanh toán';
  }
}

function openPaymentCheckout(purchase) {
  checkoutPurchase = purchase;
  document.getElementById('selected-service-code').value = '';
  updateSelectedServiceCards();
  document.getElementById('purchase-section').classList.add('d-none');
  renderPaymentCheckout();
  document.getElementById('payment-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('payment-heading').focus({ preventScroll: true });
}

function renderPaymentCheckout() {
  if (!checkoutPurchase) return;
  const purchase = checkoutPurchase;
  const service = promotionServices.find(item => item.code === purchase.service_code) || {};
  const section = document.getElementById('payment-section');
  const content = document.getElementById('payment-content');
  const amount = serviceMoney.format(Number(purchase.amount));
  const name = serviceEscape(serviceDisplayName(service) || purchase.service_code);
  const target = purchase.product?.title || purchase.campaign_title;
  section.classList.remove('d-none');
  if (purchase.status === 'approved') {
    const scheduled = purchase.starts_at && new Date(purchase.starts_at).getTime() > Date.now();
    const isBump = purchase.service_code === 'bump_listing';
    const period = isBump ? 'Tin đăng đã được đẩy lên danh sách mới nhất.'
      : `${scheduled ? 'Gói gia hạn bắt đầu' : 'Hiệu lực từ'} ${new Date(purchase.starts_at).toLocaleString('vi-VN')} đến ${new Date(purchase.ends_at).toLocaleString('vi-VN')}.`;
    content.innerHTML = `<div class="text-center">
      <span class="payment-success-icon"><i class="bi bi-check2-circle" aria-hidden="true"></i></span>
      <span class="badge rounded-pill text-bg-success mb-3">Thanh toán demo hoàn tất</span>
      <h2 class="h3 fw-bold mb-2" id="payment-heading" tabindex="-1">${scheduled ? 'Gia hạn dịch vụ thành công!' : 'Dịch vụ đã được kích hoạt!'}</h2>
      <p class="text-muted small mb-4">${serviceEscape(period)}</p>
      <div class="payment-success-summary rounded-4 bg-light p-3 p-lg-4 text-start mb-4"><dl>
        <div class="payment-detail"><dt>Dịch vụ</dt><dd class="fw-semibold">${name}</dd></div>
        ${target ? `<div class="payment-detail"><dt>Nội dung</dt><dd>${serviceEscape(target)}</dd></div>` : ''}
        <div class="payment-detail"><dt>Mã giao dịch</dt><dd class="payment-reference fw-semibold">${serviceEscape(purchase.reference)}</dd></div>
        <div class="payment-detail"><dt>Giá trị demo</dt><dd class="fw-bold text-success">${amount}</dd></div>
      </dl></div>
      <p class="small text-muted">Giao dịch mô phỏng đã được lưu trong lịch sử dịch vụ.</p>
      <div class="d-flex flex-wrap justify-content-center gap-2">
        ${purchase.product_id ? `<a class="btn btn-warning fw-semibold rounded-pill px-4" href="/product/${Number(purchase.product_id)}">Xem tin đăng <i class="bi bi-arrow-up-right ms-1" aria-hidden="true"></i></a>` : '<a class="btn btn-warning fw-semibold rounded-pill px-4" href="#active-services-section">Xem dịch vụ đang sử dụng</a>'}
        <button class="btn btn-outline-secondary rounded-pill px-4" type="button" data-close-payment>Chọn gói khác</button>
      </div>
    </div>`;
    return;
  }
  if (purchase.status !== 'pending') {
    content.innerHTML = '<h2 class="h4 fw-bold" id="payment-heading" tabindex="-1">Giao dịch đã đóng</h2><p class="text-muted">Giao dịch này không còn ở trạng thái chờ thanh toán. Vui lòng chọn một gói mới.</p><button class="btn btn-outline-secondary rounded-pill" type="button" data-close-payment>Chọn gói khác</button>';
    return;
  }
  const copy = (key, label) => `<button class="btn btn-outline-secondary rounded-circle payment-copy ms-2" type="button" data-copy-payment="${key}" aria-label="Sao chép ${label}"><i class="bi bi-copy" aria-hidden="true"></i></button>`;
  content.innerHTML = `
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
      <div><span class="text-uppercase text-warning fw-bold small">Bước 3 · Thanh toán demo</span><h2 class="h3 fw-bold mt-1 mb-0" id="payment-heading" tabindex="-1">Hoàn tất thanh toán</h2></div>
      <span class="badge rounded-pill text-bg-warning px-3 py-2"><i class="bi bi-clock me-1" aria-hidden="true"></i>Chờ thanh toán</span>
    </div>
    <div class="payment-demo-note rounded-3 p-3 small mb-4"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Đây là giao dịch mô phỏng, <strong>không cần chuyển tiền thật</strong>. Nhấn “Tôi đã chuyển khoản” để tự động xác nhận và kích hoạt gói.</div>
    <div class="row g-4">
      <div class="col-lg-5"><div class="payment-order rounded-4 p-4 h-100">
        <h3 class="h5 fw-bold mb-3"><i class="bi bi-receipt me-2" aria-hidden="true"></i>Thông tin đơn dịch vụ</h3>
        <p class="fw-bold mb-1">${name}</p>
        ${target ? `<p class="small text-muted mb-3">${serviceEscape(target)}</p>` : ''}
        <dl>
          <div class="payment-detail"><dt>Số lượng</dt><dd class="fw-semibold">${Number(purchase.duration_units)} ${serviceEscape(service.unit === '7 ngày' ? 'gói' : (service.unit || ''))}</dd></div>
          <div class="payment-detail"><dt>Thời lượng</dt><dd>${service.durationDays ? `${service.durationDays * Number(purchase.duration_units)} ngày` : 'Đẩy tin 1 lượt'}</dd></div>
          <div class="payment-detail"><dt>Mã giao dịch</dt><dd class="payment-reference fw-semibold">${serviceEscape(purchase.reference)}</dd></div>
        </dl>
        <div class="border-top pt-3 mt-3"><span class="small text-muted">Tổng thanh toán demo</span><strong class="d-block service-price fs-2 mt-1">${amount}</strong><span class="small text-muted">Không phát sinh phí bổ sung.</span></div>
      </div></div>
      <div class="col-lg-7"><div class="payment-transfer rounded-4 p-4">
        <div class="d-flex align-items-center gap-3 mb-3"><span class="service-icon"><i class="bi bi-bank" aria-hidden="true"></i></span><div><h3 class="h5 fw-bold mb-1">Chuyển khoản ngân hàng</h3><span class="small text-muted">Tài khoản mô phỏng dành cho bản demo</span></div></div>
        <dl>
          <div class="payment-detail"><dt>Ngân hàng</dt><dd class="fw-semibold">${serviceEscape(promotionPayment?.bankName || 'Ngân hàng mô phỏng Patuhi')}</dd></div>
          <div class="payment-detail"><dt>Chủ tài khoản</dt><dd class="fw-semibold">${serviceEscape(promotionPayment?.accountName || 'PATUHI DEMO')}</dd></div>
          <div class="payment-detail"><dt>Tài khoản demo</dt><dd class="fw-semibold">${serviceEscape(promotionPayment?.accountNumber || 'DEMO-PATUHI-8888')}${copy('account', 'tài khoản demo')}</dd></div>
          <div class="payment-detail"><dt>Số tiền</dt><dd class="fw-bold">${amount}${copy('amount', 'số tiền')}</dd></div>
          <div class="payment-detail"><dt>Nội dung</dt><dd class="payment-reference fw-semibold">${serviceEscape(purchase.reference)}${copy('reference', 'nội dung chuyển khoản')}</dd></div>
        </dl>
        <div class="alert alert-danger small mt-3 mb-0 d-none" id="payment-error" role="alert"></div>
        <button class="btn btn-warning text-dark fw-bold rounded-pill w-100 py-3 mt-4" type="button" data-confirm-payment ${confirmingServicePayment ? 'disabled' : ''}>${confirmingServicePayment ? '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Đang xác nhận...' : '<i class="bi bi-check-circle me-2" aria-hidden="true"></i>Tôi đã chuyển khoản'}</button>
        <p class="small text-muted text-center mt-2 mb-0">Xác nhận xong, dịch vụ được kích hoạt tự động.</p>
      </div><button class="btn btn-link text-secondary small w-100 mt-2" type="button" data-close-payment ${confirmingServicePayment ? 'disabled' : ''}>Để sau, thanh toán từ lịch sử dịch vụ</button></div>
    </div>`;
}

async function copyPaymentValue(key) {
  if (!checkoutPurchase) return;
  const value = { account: promotionPayment?.accountNumber || 'DEMO-PATUHI-8888', amount: String(Number(checkoutPurchase.amount)), reference: checkoutPurchase.reference }[key];
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    PatuhiApp.showToast('Đã sao chép thông tin thanh toán demo.', 'success');
  } catch (error) { PatuhiApp.showToast('Bạn có thể bôi đen thông tin để sao chép thủ công.', 'info'); }
}

async function confirmServicePayment() {
  if (!checkoutPurchase || checkoutPurchase.status !== 'pending' || confirmingServicePayment) return;
  const purchaseId = checkoutPurchase.id;
  confirmingServicePayment = true;
  renderPaymentCheckout();
  try {
    const response = await fetch(`/api/promotions/purchases/${purchaseId}/confirm-payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.message || 'Chưa xác nhận được thanh toán. Vui lòng thử lại.');
    checkoutPurchase = { ...checkoutPurchase, ...json.data.purchase };
    renderPaymentCheckout();
    PatuhiApp.showToast(json.message, 'success');
    await loadPromotionPurchases();
    document.getElementById('payment-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('payment-heading').focus({ preventScroll: true });
  } catch (error) {
    const errorBox = document.getElementById('payment-error');
    errorBox.textContent = error.message;
    errorBox.classList.remove('d-none');
  } finally {
    confirmingServicePayment = false;
    const button = document.querySelector('[data-confirm-payment]');
    if (button) {
      button.disabled = false;
      button.innerHTML = '<i class="bi bi-check-circle me-2" aria-hidden="true"></i>Tôi đã chuyển khoản';
    }
    const closeButton = document.querySelector('[data-close-payment]');
    if (closeButton) closeButton.disabled = false;
  }
}

async function loadPromotionPurchases() {
  const requestId = ++promotionHistoryRequest;
  const container = document.getElementById('purchase-history');
  if (!serviceUser) {
    activePromotionPurchases = [];
    renderActiveServices();
    container.innerHTML = '<div class="text-muted small py-3">Đăng nhập để thanh toán và xem lịch sử dịch vụ.</div>';
    return;
  }
  renderActiveServices('loading');
  container.innerHTML = '<div class="text-muted small py-3">Đang tải lịch sử...</div>';
  try {
    const response = await fetch('/api/promotions/mine', { headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` } });
    const json = await response.json();
    if (requestId !== promotionHistoryRequest) return;
    if (!response.ok) throw new Error(json.message || 'Không tải được lịch sử.');
    promotionServices = json.data.services || promotionServices;
    const services = new Map(promotionServices.map(item => [item.code, item]));
    const purchases = json.data.purchases || [];
    promotionPurchases = purchases;
    activePromotionPurchases = json.data.activePurchases || purchases;
    renderPromotionCatalog();
    renderActiveServices();
    if (checkoutPurchase) {
      const updated = purchases.find(purchase => purchase.id === checkoutPurchase.id);
      if (updated) checkoutPurchase = { ...checkoutPurchase, ...updated };
      renderPaymentCheckout();
    }
    if (!purchases.length) { container.innerHTML = '<div class="text-muted small py-3">Bạn chưa có giao dịch dịch vụ nào.</div>'; return; }
    container.innerHTML = purchases.map(purchase => {
      const service = services.get(purchase.service_code) || {};
      const [label, tone] = getPurchaseStatus(purchase, service);
      const start = purchase.starts_at ? ` · Hiệu lực từ ${new Date(purchase.starts_at).toLocaleString('vi-VN')}` : '';
      const period = purchase.ends_at ? ` · Hết hạn ${new Date(purchase.ends_at).toLocaleString('vi-VN')}` : '';
      const target = purchase.product ? ` · ${serviceEscape(purchase.product.title)}` : (purchase.campaign_title ? ` · ${serviceEscape(purchase.campaign_title)}` : '');
      return `<div class="service-history-row py-3 d-flex flex-wrap justify-content-between align-items-center gap-2"><div><strong>${serviceEscape(serviceDisplayName(service) || purchase.service_code)}</strong><span class="text-muted small">${target} · Mã ${serviceEscape(purchase.reference)}${start}${period}</span>${purchase.admin_note ? `<div class="text-muted small">Ghi chú: ${serviceEscape(purchase.admin_note)}</div>` : ''}</div><div class="text-end"><span class="badge text-bg-${tone}">${label}</span><div class="small fw-semibold mt-1">${serviceMoney.format(Number(purchase.amount))}</div>${purchase.status === 'pending' ? `<button class="btn btn-sm btn-outline-warning text-dark rounded-pill mt-2" type="button" data-pay-purchase="${Number(purchase.id)}">Tiếp tục thanh toán</button>` : ''}</div></div>`;
    }).join('');
  } catch (error) {
    if (requestId !== promotionHistoryRequest) return;
    activePromotionPurchases = [];
    if (promotionServices.length) renderPromotionCatalog();
    renderActiveServices('error');
    container.innerHTML = `<div class="alert alert-danger small">${serviceEscape(error.message)}</div>`;
  }
}

function isActivePurchase(purchase, service, now = Date.now()) {
  if (!service || purchase.service_code !== service.code || purchase.status !== 'approved' || service.code === 'bump_listing' || !purchase.starts_at || !purchase.ends_at) return false;
  return new Date(purchase.starts_at).getTime() <= now && new Date(purchase.ends_at).getTime() > now;
}

function isServiceCurrentlyActive(code) {
  const service = promotionServices.find(item => item.code === code);
  return activePromotionPurchases.some(purchase => isActivePurchase(purchase, service));
}

function getPurchaseStatus(purchase, service, now = Date.now()) {
  if (isActivePurchase(purchase, service, now)) return ['Đang sử dụng', 'success'];
  if (purchase.status === 'approved' && service.code === 'bump_listing') return ['Đã thực hiện', 'success'];
  if (purchase.status === 'approved' && purchase.ends_at && new Date(purchase.ends_at).getTime() <= now) return ['Đã hết hạn', 'secondary'];
  if (purchase.status === 'approved' && purchase.starts_at && new Date(purchase.starts_at).getTime() > now) return ['Sắp có hiệu lực', 'info'];
  return serviceStatus[purchase.status] || ['Không rõ', 'secondary'];
}

function renderActiveServices(state = 'ready') {
  const section = document.getElementById('active-services-section');
  const list = document.getElementById('active-services-list');
  if (!section || !list) return;
  if (!serviceUser) {
    list.innerHTML = '<div class="col-12 text-muted small"><a href="/login?redirect=%2Fservices">Đăng nhập</a> để xem gói và dịch vụ đang sử dụng.</div>';
    return;
  }
  if (state === 'loading') {
    list.innerHTML = '<div class="col-12 text-muted small">Đang kiểm tra gói đang sử dụng...</div>';
    return;
  }
  if (state === 'error') {
    list.innerHTML = '<div class="col-12 text-danger small">Chưa thể kiểm tra gói đang sử dụng. Nhấn “Làm mới” ở phần Lịch sử dịch vụ để thử lại.</div>';
    return;
  }
  const services = new Map(promotionServices.map(service => [service.code, service]));
  const activePurchases = activePromotionPurchases.filter(purchase => isActivePurchase(purchase, services.get(purchase.service_code)));
  if (!activePurchases.length) {
    list.innerHTML = '<div class="col-12"><div class="bg-light rounded-3 p-3"><strong><i class="bi bi-tag-fill me-2"></i>Đăng tin miễn phí</strong><p class="small text-muted mt-2 mb-0">Bạn đang sử dụng đăng tin thông thường miễn phí. Chưa có gói hoặc dịch vụ trả phí nào đang có hiệu lực.</p></div></div>';
    return;
  }
  list.innerHTML = activePurchases.map(purchase => {
    const service = services.get(purchase.service_code) || {};
    const target = purchase.product?.title ? `<div class="small text-muted mt-1">Tin đăng: ${serviceEscape(purchase.product.title)}</div>` : (purchase.campaign_title ? `<div class="small text-muted mt-1">Chiến dịch: ${serviceEscape(purchase.campaign_title)}</div>` : '');
    const endsAt = new Date(purchase.ends_at).toLocaleString('vi-VN');
    return `<div class="col-md-6"><div class="active-service-card rounded-3 p-3 h-100 d-flex align-items-start gap-3"><span class="service-icon flex-shrink-0"><i class="bi ${serviceEscape(service.icon || 'bi-stars')}"></i></span><div><div class="d-flex flex-wrap align-items-center gap-2"><strong>${serviceEscape(serviceDisplayName(service) || purchase.service_code)}</strong><span class="badge text-bg-success">Đang sử dụng</span></div>${target}<div class="small text-muted mt-1">Có hiệu lực đến ${endsAt}</div></div></div></div>`;
  }).join('');
}
