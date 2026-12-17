// Không gian quản trị Patuhi: điều hướng, thống kê và các thao tác quản lý.
const adminViews = {
  overview: { title: 'Tổng quan', description: 'Một góc nhìn rõ ràng về hoạt động trên sàn của bạn.' },
  pending: { title: 'Quản lý tin đăng', description: 'Chăm chút nội dung để mỗi tin đăng đều có giá trị.', endpoint: 'products', container: 'admin-products-container', fields: { q: 'admin-search-product', status: 'pending-status-filter', limit: 'pending-limit', from_date: 'pending-from-date', to_date: 'pending-to-date' } },
  products: { title: 'Quản lý sản phẩm', description: 'Theo dõi và quản lý tất cả sản phẩm đã được đăng trên sàn.', endpoint: 'products', container: 'admin-all-products-container', fields: { q: 'admin-search-all-product', status: 'all-products-status-filter', limit: 'all-products-limit', from_date: 'products-from-date', to_date: 'products-to-date' } },
  users: { title: 'Quản lý người dùng', description: 'Kết nối và quản lý cộng đồng Patuhi ở một nơi.', endpoint: 'users', container: 'admin-users-container', fields: { q: 'admin-search-user', role: 'admin-filter-role', status: 'admin-filter-status', limit: 'users-limit' } },
  categories: { title: 'Quản lý danh mục', description: 'Tổ chức sản phẩm gọn gàng, giúp mua bán dễ dàng hơn.', fields: { q: 'admin-search-category' } },
  reports: { title: 'Báo cáo vi phạm', description: 'Lắng nghe phản ánh, bảo vệ trải nghiệm của cộng đồng.', endpoint: 'reports', container: 'admin-reports-container', fields: { status: 'admin-filter-report-status', limit: 'reports-limit' } },
  comments: { title: 'Quản lý bình luận', description: 'Giữ những cuộc trao đổi hữu ích và đánh giá đáng tin cậy.', endpoint: 'comments', container: 'admin-comments-container', fields: { q: 'admin-search-comment', status: 'comment-status-filter', limit: 'comments-limit' } },
  promotions: { title: 'Dịch vụ & thanh toán', description: 'Theo dõi các giao dịch dịch vụ cũ của người bán.', fields: {} },
  membership: { title: 'Hội viên & doanh thu', description: 'Cấu hình bảng giá, theo dõi giao dịch và quyền lợi hội viên.', fields: {} },
  settings: { title: 'Cài đặt', description: 'Quản lý xác minh bảo vệ tài khoản trên Patuhi.', fields: {} }
};
const adminState = { tab: 'overview', pages: {}, requests: {}, timers: {}, cache: {}, stats: null, user: null, action: null, violationBanThreshold: null, statusDateRange: { from_date: '', to_date: '' } };
const adminNumber = new Intl.NumberFormat('vi-VN');
const adminStatusInfo = {
  pending: ['Chờ duyệt', 'amber'], approved: ['Đã duyệt', 'green'], rejected: ['Bị từ chối', 'red'],
  sold: ['Đã bán', 'blue'], hidden: ['Đã ẩn', ''], active: ['Hoạt động', 'green'], locked: ['Đã khóa', 'red'],
  reviewed: ['Đã xem xét', 'blue'], resolved: ['Đã giải quyết', 'green'], dismissed: ['Đã bác bỏ', '']
};
const adminReasons = { fraud: 'Nghi ngờ lừa đảo', fake: 'Hàng giả, hàng nhái', offensive: 'Nội dung phản cảm', wrong_category: 'Sai danh mục', other: 'Lý do khác' };
const adminRoleNames = { admin: 'Quản trị viên', member: 'Thành viên', guest: 'Khách' };
const adminTones = ['tone-blue', 'tone-sage', 'tone-amber', 'tone-rose'];

document.addEventListener('DOMContentLoaded', async () => {
  const user = await PatuhiApp.checkAuth();
  if (!user || user.role !== 'admin') {
    window.location.href = '/login?redirect=/admin';
    return;
  }
  adminState.user = user;
  const name = user.full_name || user.username;
  document.getElementById('admin-user-name').textContent = name;
  document.getElementById('admin-user-initials').textContent = adminInitials(name);
  document.getElementById('admin-welcome-title').textContent = `Chào mừng trở lại, ${name}!`;
  document.getElementById('admin-today').textContent = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

  bindAdminEvents();
  applyAdminUrl();
  renderOverviewPlaceholders();
  await Promise.all([loadDashboardStats(), switchAdminTab(adminState.tab, false)]);
  document.body.dataset.adminReady = 'true';
});

function escapeAdminHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function adminInitials(name) {
  return String(name || 'P').trim().split(/\s+/).slice(-2).map((part) => part[0] || '').join('').toUpperCase();
}

function adminSafeImage(value) {
  if (!value) return '';
  try {
    const url = new URL(value, window.location.origin);
    return ['http:', 'https:'].includes(url.protocol) ? escapeAdminHtml(url.href) : '';
  } catch (error) { return ''; }
}

function adminAvatar(user, large = false) {
  const name = user.full_name || user.username || 'Người dùng';
  const image = adminSafeImage(user.avatar);
  return `<span class="admin-avatar ${adminTones[Math.abs(Number(user.id) || 0) % 4]} ${large ? 'large' : ''}">${escapeAdminHtml(adminInitials(name))}${image ? `<img src="${image}" alt="" loading="lazy" data-admin-image>` : ''}</span>`;
}

function adminThumbnail(product = {}) {
  const images = product.images || [];
  const image = adminSafeImage((images.find((item) => item.is_primary) || images[0])?.image_url);
  return `<span class="admin-product-thumb"><i class="bi bi-image" aria-hidden="true"></i>${image ? `<img src="${image}" alt="" loading="lazy" data-admin-image>` : ''}</span>`;
}

function adminBadge(status, report = false) {
  const key = String(status || '').toLowerCase();
  const [label, tone] = report && key === 'pending' ? ['Chờ xử lý', 'amber'] : adminStatusInfo[key] || ['Không xác định', ''];
  return `<span class="admin-status ${tone}">${label}</span>`;
}

function adminDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const full = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  return `<time class="admin-cell-date" datetime="${date.toISOString()}" title="${escapeAdminHtml(full)}">${escapeAdminHtml(PatuhiApp.formatTimeAgo(value))}</time>`;
}

function adminToast(message, type = 'success') {
  PatuhiApp.showToast(escapeAdminHtml(message || 'Đã cập nhật thành công.'), type);
}

async function adminRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  const json = await response.json();
  if (!response.ok || json.success === false) throw new Error(json.message || 'Không thể tải dữ liệu. Vui lòng thử lại.');
  return json;
}

function adminLoading(label = 'Đang tải dữ liệu...') {
  return `<div class="admin-loading" role="status"><span class="spinner-border" aria-hidden="true"></span>${escapeAdminHtml(label)}</div>`;
}

function adminEmpty(title, description, icon = 'bi-inbox', button = '', compact = false) {
  return `<div class="admin-empty-state ${compact ? 'compact' : ''}"><span class="admin-empty-icon"><i class="bi ${icon}" aria-hidden="true"></i></span><h3>${escapeAdminHtml(title)}</h3><p>${escapeAdminHtml(description)}</p>${button}</div>`;
}

function adminError(message, tab) {
  return adminEmpty('Chưa thể tải dữ liệu', message, 'bi-wifi-off', `<button class="btn admin-btn-secondary" data-retry-tab="${tab}"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i>Thử lại</button>`);
}

function bindAdminEvents() {
  const editModal = document.getElementById('adminProductEditModal');
  editModal.addEventListener('hide.bs.modal', event => {
    if (editModal.dataset.busy === 'true') event.preventDefault();
  });
  editModal.addEventListener('hidden.bs.modal', () => {
    document.getElementById('admin-product-edit-frame').removeAttribute('src');
    delete editModal.dataset.productId;
  });
  window.addEventListener('message', async event => {
    const frame = document.getElementById('admin-product-edit-frame');
    if (event.origin !== window.location.origin || event.source !== frame.contentWindow || !editModal.dataset.productId) return;
    if (event.data?.type === 'admin-product-edit-busy') {
      editModal.dataset.busy = String(event.data.busy === true);
      editModal.querySelector('.btn-close').disabled = event.data.busy === true;
    }
    if (event.data?.type === 'admin-product-edit-cancel') bootstrap.Modal.getInstance(editModal)?.hide();
    if (event.data?.type === 'admin-product-edit-saved' && String(event.data.id) === editModal.dataset.productId) {
      editModal.dataset.busy = 'false';
      editModal.querySelector('.btn-close').disabled = false;
      bootstrap.Modal.getInstance(editModal)?.hide();
      adminToast('Đã cập nhật sản phẩm thành công.');
      await Promise.all([loadActiveAdminView(), loadDashboardStats()]);
    }
  });
  document.getElementById('admin-recaptcha-form').addEventListener('submit', saveAdminRecaptcha);
  document.addEventListener('click', handleAdminClick);
  document.addEventListener('error', (event) => {
    if (event.target.matches?.('img[data-admin-image]')) event.target.remove();
  }, true);
  document.getElementById('admin-logout').addEventListener('click', () => PatuhiApp.logout());
  document.getElementById('admin-refresh').addEventListener('click', refreshAdmin);
  document.getElementById('product-status-date-form').addEventListener('submit', applyProductStatusDates);
  document.getElementById('product-status-reset').addEventListener('click', resetProductStatusDates);
  ['product-status-from-date', 'product-status-to-date'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      ['product-status-from-date', 'product-status-to-date'].forEach(fieldId => document.getElementById(fieldId).setCustomValidity(''));
      document.getElementById('product-status-date-error').hidden = true;
    });
  });
  document.getElementById('admin-add-category').addEventListener('click', () => openCategoryModal());
  document.getElementById('category-form').addEventListener('submit', handleSaveCategory);
  document.getElementById('admin-action-form').addEventListener('submit', submitAdminAction);
  document.getElementById('promotion-status-filter').addEventListener('change', loadAdminPromotions);
  document.getElementById('refresh-promotions').addEventListener('click', loadAdminPromotions);
  document.getElementById('refresh-membership').addEventListener('click', loadAdminMembership);
  document.getElementById('admin-payment-status').addEventListener('change', loadAdminMembership);
  document.getElementById('admin-membership-plans').addEventListener('click', handleAdminMembershipClick);
  document.getElementById('admin-membership-services').addEventListener('click', handleAdminMembershipClick);
  document.getElementById('cat-name').addEventListener('input', () => {
    document.getElementById('cat-name').setCustomValidity('');
    updateCategoryPreview();
  });
  document.getElementById('cat-icon').addEventListener('change', updateCategoryPreview);
  document.getElementById('admin-action-note').addEventListener('input', (event) => event.target.setCustomValidity(''));
  document.getElementById('admin-action-product-status').addEventListener('change', updateAdminProductStatusNote);
  document.getElementById('userProfileModal').addEventListener('hide.bs.modal', () => adminState.requests.profile?.abort());
  for (const modalId of ['categoryModal', 'adminActionModal']) {
    document.getElementById(modalId).addEventListener('hide.bs.modal', (event) => {
      if (event.target.querySelector('form').dataset.busy === 'true') event.preventDefault();
    });
  }
  Object.entries(adminViews).forEach(([tab, view]) => {
    Object.entries(view.fields || {}).forEach(([key, id]) => {
      document.getElementById(id).addEventListener(key === 'q' ? 'input' : 'change', () => {
        clearTimeout(adminState.timers[tab]);
        adminState.requests[tab]?.abort();
        adminState.pages[tab] = 1;
        syncAdminUrl(true);
        if (tab === 'categories') return renderAdminCategories();
        if (key === 'q') adminState.timers[tab] = setTimeout(() => loadAdminList(tab), 300);
        else loadAdminList(tab);
      });
    });
  });
  window.addEventListener('popstate', () => {
    applyAdminUrl();
    switchAdminTab(adminState.tab, false);
  });
}

function applyAdminUrl() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  adminState.tab = Object.hasOwn(adminViews, tab) ? tab : 'overview';
  adminState.pages[adminState.tab] = Math.max(1, parseInt(params.get('page'), 10) || 1);
  if (['overview', 'pending', 'products'].includes(adminState.tab)) {
    adminState.statusDateRange = { from_date: params.get('from_date') || '', to_date: params.get('to_date') || '' };
    document.getElementById('product-status-from-date').value = adminState.statusDateRange.from_date;
    document.getElementById('product-status-to-date').value = adminState.statusDateRange.to_date;
  }
  Object.entries(adminViews[adminState.tab].fields || {}).forEach(([key, id]) => {
    const field = document.getElementById(id);
    const value = params.get(key);
    if (field.tagName === 'SELECT') {
      field.value = [...field.options].some((option) => option.value === value) ? value : field.options[0].value;
    } else field.value = value || '';
  });
}

function syncAdminUrl(replace = false) {
  const url = new URL(window.location.href);
  ['tab', 'q', 'status', 'role', 'page', 'limit', 'from_date', 'to_date'].forEach((key) => url.searchParams.delete(key));
  if (adminState.tab !== 'overview') {
    url.searchParams.set('tab', adminState.tab);
    Object.entries(adminViews[adminState.tab].fields).forEach(([key, id]) => {
      const value = document.getElementById(id).value.trim();
      if (value && !(key === 'limit' && value === '10')) url.searchParams.set(key, value);
    });
    if (adminState.pages[adminState.tab] > 1) url.searchParams.set('page', adminState.pages[adminState.tab]);
  } else {
    Object.entries(adminState.statusDateRange).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
    });
  }
  if (url.href !== window.location.href) window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
}

function switchAdminTab(tab, updateUrl = true) {
  if (!Object.hasOwn(adminViews, tab)) return;
  adminState.tab = tab;
  Object.keys(adminViews).forEach((key) => {
    document.getElementById(`admin-tab-${key}`).classList.toggle('d-none', key !== tab);
    const button = document.getElementById(`tab-btn-${key}`);
    button.classList.toggle('active', key === tab);
    if (key === tab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const view = adminViews[tab];
  document.getElementById('admin-page-title').textContent = view.title;
  document.getElementById('admin-page-description').textContent = view.description;
  document.getElementById('admin-breadcrumb-current').textContent = tab === 'pending' ? 'Tin đăng' : view.title;
  document.title = `${view.title} — Patuhi Admin`;
  bootstrap.Offcanvas.getInstance(document.getElementById('adminSidebar'))?.hide();
  if (updateUrl) {
    syncAdminUrl();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return loadActiveAdminView();
}

function loadActiveAdminView() {
  if (adminState.tab === 'settings') return loadAdminRecaptcha();
  if (adminState.tab === 'overview') return Promise.all([loadOverviewProducts(), loadProductStatusStats()]);
  if (adminState.tab === 'categories') return loadAdminCategories();
  if (adminState.tab === 'promotions') return loadAdminPromotions();
  if (adminState.tab === 'membership') return loadAdminMembership();
  return loadAdminList(adminState.tab);
}

function renderAdminRecaptcha(data) {
  document.getElementById('admin-recaptcha-enabled').checked = data.enabled;
  document.getElementById('admin-recaptcha-status').textContent = data.configured
    ? `Đã cấu hình khóa Google. reCAPTCHA đang ${data.enabled ? 'bật' : 'tắt'}.`
    : 'Chưa cấu hình đủ khóa Google. Cần thêm Site Key và Secret Key trước khi bật reCAPTCHA.';
}

async function loadAdminRecaptcha() {
  const toggle = document.getElementById('admin-recaptcha-enabled');
  const button = document.getElementById('admin-recaptcha-save');
  if (document.getElementById('admin-recaptcha-form').dataset.busy === 'true') return;
  toggle.disabled = button.disabled = true;
  try {
    const { data } = await adminRequest('/api/admin/settings/recaptcha', { cache: 'no-store' });
    renderAdminRecaptcha(data);
    toggle.disabled = button.disabled = false;
  } catch (error) {
    document.getElementById('admin-recaptcha-status').textContent = error.message;
  }
}

async function saveAdminRecaptcha(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.busy === 'true') return;
  const toggle = document.getElementById('admin-recaptcha-enabled');
  const button = document.getElementById('admin-recaptcha-save');
  form.dataset.busy = 'true';
  toggle.disabled = button.disabled = true;
  button.textContent = 'Đang lưu...';
  try {
    const result = await adminRequest('/api/admin/settings/recaptcha', {
      method: 'PATCH', body: JSON.stringify({ enabled: toggle.checked })
    });
    renderAdminRecaptcha(result.data);
    adminToast(result.message);
  } catch (error) {
    document.getElementById('admin-recaptcha-status').textContent = error.message;
    adminToast(error.message, 'danger');
  } finally {
    form.dataset.busy = 'false';
    toggle.disabled = button.disabled = false;
    button.textContent = 'Lưu cài đặt';
  }
}

function handleAdminMembershipClick(event) {
  const button = event.target.closest('[data-save-plan], [data-save-service]');
  if (!button) return;
  if (button.dataset.savePlan) return saveAdminMembershipPlan(button);
  if (button.dataset.saveService) return saveAdminMembershipService(button);
}

async function loadAdminMembership() {
  const plansNode = document.getElementById('admin-membership-plans');
  const servicesNode = document.getElementById('admin-membership-services');
  for (const node of [plansNode, servicesNode, document.getElementById('admin-membership-payments'), document.getElementById('admin-active-subscriptions'), document.getElementById('admin-membership-usage')]) node.innerHTML = adminLoading('Đang tải...');
  try {
    const status = document.getElementById('admin-payment-status').value;
    const [plansResponse, servicesResponse, overviewResponse, paymentsResponse, usageResponse] = await Promise.all([
      adminRequest('/api/admin/membership/plans'), adminRequest('/api/admin/membership/services'),
      adminRequest('/api/admin/membership/overview'), adminRequest(`/api/admin/payments?status=${encodeURIComponent(status)}`), adminRequest('/api/admin/quota-usage')
    ]);
    const plans = plansResponse.data.plans || [];
    const services = servicesResponse.data.services || [];
    const overview = overviewResponse.data;
    document.getElementById('membership-revenue-total').textContent = PatuhiApp.formatPrice(overview.revenue_total);
    document.getElementById('membership-pro-count').textContent = adminNumber.format(overview.membership_counts.pro || 0);
    document.getElementById('membership-vip-count').textContent = adminNumber.format(overview.membership_counts.vip || 0);
    plansNode.innerHTML = `<table class="table table-sm align-middle"><thead><tr><th>Gói</th><th>Giá</th><th>Chu kỳ</th><th>Lượt đăng</th><th>Tin hoạt động</th><th>Đẩy</th><th>VIP</th><th>VIP/ngày</th><th>Mở bán</th><th></th></tr></thead><tbody>${plans.map(plan => `<tr data-admin-plan="${Number(plan.id)}"><th>${escapeAdminHtml(plan.name)} <small class="text-muted">${escapeAdminHtml(plan.code)}</small></th><td><input class="form-control form-control-sm" type="number" min="0" step="1000" data-plan-field="price" value="${Number(plan.price)}" aria-label="Giá ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="1" data-plan-field="cycle_days" value="${Number(plan.cycle_days)}" aria-label="Chu kỳ ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-plan-field="listing_quota" value="${Number(plan.listing_quota)}" aria-label="Lượt đăng ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-plan-field="active_listing_limit" value="${Number(plan.active_listing_limit)}" aria-label="Tin hoạt động ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-plan-field="boost_quota" value="${Number(plan.boost_quota)}" aria-label="Lượt đẩy ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-plan-field="vip_quota" value="${Number(plan.vip_quota)}" aria-label="Lượt VIP ${escapeAdminHtml(plan.name)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-plan-field="vip_days" value="${Number(plan.vip_days)}" aria-label="Ngày VIP ${escapeAdminHtml(plan.name)}"></td><td><input type="checkbox" class="form-check-input" data-plan-field="is_enabled" ${plan.is_enabled ? 'checked' : ''} aria-label="Bật gói ${escapeAdminHtml(plan.name)}"></td><td><button class="btn admin-btn-primary btn-sm" type="button" data-save-plan="${Number(plan.id)}">Lưu</button></td></tr>`).join('')}</tbody></table>`;
    servicesNode.innerHTML = `<table class="table table-sm align-middle"><thead><tr><th>Dịch vụ</th><th>Loại</th><th>Giá</th><th>Số lượt</th><th>Thời hạn ngày</th><th>Mở bán</th><th></th></tr></thead><tbody>${services.map(service => `<tr data-admin-service="${Number(service.id)}"><th>${escapeAdminHtml(service.name)} <small class="text-muted">${escapeAdminHtml(service.code)}</small></th><td>${escapeAdminHtml(service.service_type)}</td><td><input class="form-control form-control-sm" type="number" min="0" step="1000" data-service-field="price" value="${Number(service.price)}"></td><td><input class="form-control form-control-sm" type="number" min="1" data-service-field="quantity" value="${Number(service.quantity)}"></td><td><input class="form-control form-control-sm" type="number" min="0" data-service-field="duration_days" value="${Number(service.duration_days)}"></td><td><input type="checkbox" class="form-check-input" data-service-field="is_enabled" ${service.is_enabled ? 'checked' : ''} aria-label="Bật ${escapeAdminHtml(service.name)}"></td><td><button class="btn admin-btn-primary btn-sm" type="button" data-save-service="${Number(service.id)}">Lưu</button></td></tr>`).join('')}</tbody></table>`;
    const orders = paymentsResponse.data.orders || [];
    document.getElementById('admin-membership-payments').innerHTML = adminTable(['Mã đơn', 'Người mua', 'Gói/dịch vụ', 'Số tiền', 'Trạng thái', 'Ngày tạo'], orders.map(order => `<tr><td class="payment-reference">${escapeAdminHtml(order.reference)}</td><td>${escapeAdminHtml(order.user?.full_name || order.user?.username || 'Tài khoản đã gỡ')}<span class="admin-cell-subtitle">#${Number(order.user_id)}</span></td><td>${escapeAdminHtml(order.metadata?.name || order.item_code)}</td><td>${escapeAdminHtml(PatuhiApp.formatPrice(order.amount))}</td><td>${adminBadge(order.status)}</td><td>${adminDate(order.created_at || order.createdAt)}</td></tr>`));
    const subscriptions = overview.active_subscriptions || [];
    document.getElementById('admin-active-subscriptions').innerHTML = adminTable(['Hội viên', 'Tài khoản', 'Bắt đầu', 'Hết hạn', 'Trạng thái'], subscriptions.map(subscription => `<tr><td>${escapeAdminHtml(subscription.plan?.name || subscription.plan?.code || '—')}</td><td>${escapeAdminHtml(subscription.user?.full_name || subscription.user?.username || '—')}<span class="admin-cell-subtitle">${escapeAdminHtml(subscription.user?.email || '')}</span></td><td>${adminDate(subscription.starts_at)}</td><td>${adminDate(subscription.ends_at)}</td><td>${adminBadge('approved')}</td></tr>`));
    const usage = usageResponse.data.usage || [];
    document.getElementById('admin-membership-usage').innerHTML = adminTable(['Người dùng', 'Quyền lợi', 'Tin đăng', 'Số lượng', 'Thời gian'], usage.map(row => `<tr><td>${escapeAdminHtml(row.user?.full_name || row.user?.username || `#${row.user_id}`)}</td><td>${escapeAdminHtml(row.action.replaceAll('_', ' '))}</td><td>${escapeAdminHtml(row.product?.title || '—')}</td><td>${Number(row.quantity)}</td><td>${adminDate(row.created_at || row.createdAt)}</td></tr>`));
  } catch (error) {
    for (const node of [plansNode, servicesNode, document.getElementById('admin-membership-payments'), document.getElementById('admin-active-subscriptions'), document.getElementById('admin-membership-usage')]) node.innerHTML = adminEmpty('Chưa thể tải dữ liệu', error.message, 'bi-wifi-off');
  }
}

async function saveAdminMembershipPlan(button) {
  const row = button.closest('[data-admin-plan]'); const body = {};
  row.querySelectorAll('[data-plan-field]').forEach(input => { body[input.dataset.planField] = input.type === 'checkbox' ? input.checked : Number(input.value); });
  button.disabled = true;
  try { const json = await adminRequest(`/api/admin/membership/plans/${button.dataset.savePlan}`, { method: 'PATCH', body: JSON.stringify(body) }); adminToast(json.message); await loadAdminMembership(); }
  catch (error) { adminToast(error.message, 'danger'); }
  finally { button.disabled = false; }
}

async function saveAdminMembershipService(button) {
  const row = button.closest('[data-admin-service]'); const body = {};
  row.querySelectorAll('[data-service-field]').forEach(input => { body[input.dataset.serviceField] = input.type === 'checkbox' ? input.checked : Number(input.value); });
  button.disabled = true;
  try { const json = await adminRequest(`/api/admin/membership/services/${button.dataset.saveService}`, { method: 'PATCH', body: JSON.stringify(body) }); adminToast(json.message); await loadAdminMembership(); }
  catch (error) { adminToast(error.message, 'danger'); }
  finally { button.disabled = false; }
}

async function loadAdminPromotions() {
  const container = document.getElementById('admin-promotions-container');
  if (!container) return;
  container.innerHTML = adminLoading('Đang tải yêu cầu dịch vụ...');
  try {
    const status = document.getElementById('promotion-status-filter').value;
    const json = await adminRequest(`/api/admin/promotions?status=${encodeURIComponent(status)}`);
    const purchases = json.data.purchases || [];
    adminState.cache.promotions = purchases;
    document.getElementById('promotions-result-count').textContent = adminNumber.format(purchases.length);
    container.innerHTML = purchases.length ? renderAdminPromotions(purchases) : adminEmpty('Chưa có yêu cầu dịch vụ', 'Các yêu cầu quảng bá và gói người bán sẽ hiển thị tại đây.', 'bi-stars', '', true);
  } catch (error) { container.innerHTML = adminEmpty('Chưa thể tải yêu cầu', error.message, 'bi-wifi-off', '<button class="btn admin-btn-secondary" data-retry-tab="promotions"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i>Thử lại</button>'); }
}

function renderAdminPromotions(purchases) {
  const names = { bump_listing: 'Đẩy tin lên đầu', featured_listing: 'Tin nổi bật', vip_listing: 'Tin VIP', seller_pro: 'Người bán PRO', professional_store: 'Gian hàng chuyên nghiệp', banner_ad: 'Banner quảng cáo' };
  return adminTable(['Dịch vụ / Nội dung', 'Người gửi', 'Giá trị', 'Trạng thái', 'Thời gian', 'Thao tác'], purchases.map((purchase) => {
    const id = Number(purchase.id);
    const buyer = purchase.buyer || {};
    const content = purchase.product?.id
      ? `<a class="admin-cell-title" href="/product/${Number(purchase.product.id)}" target="_blank" rel="noopener">${escapeAdminHtml(purchase.product.title)}</a>`
      : purchase.service_code === 'banner_ad'
        ? `<span class="admin-cell-title">${escapeAdminHtml(purchase.campaign_title || 'Banner')}</span><a class="admin-cell-subtitle" href="${adminSafeImage(purchase.campaign_image_url)}" target="_blank" rel="noopener">Xem ảnh banner</a>`
        : '<span class="admin-cell-subtitle">Gói tài khoản</span>';
    const [statusLabel, tone] = ({ pending: ['Chờ thanh toán', 'amber'], approved: ['Đã kích hoạt', 'green'], rejected: ['Đã từ chối', 'red'] })[purchase.status] || ['Không rõ', ''];
    const actions = purchase.status === 'pending'
      ? `<button class="btn admin-btn-success" data-action="approve-promotion" data-id="${id}"><i class="bi bi-check-lg" aria-hidden="true"></i>Xác nhận đã thu</button><button class="btn admin-btn-reject" data-action="reject-promotion" data-id="${id}"><i class="bi bi-x-lg" aria-hidden="true"></i>Từ chối</button>`
      : `<span class="admin-cell-subtitle">${escapeAdminHtml(purchase.admin_note || (purchase.ends_at ? `Hết hạn ${new Date(purchase.ends_at).toLocaleDateString('vi-VN')}` : ''))}</span>`;
    return `<tr><td><span class="admin-cell-title">${escapeAdminHtml(names[purchase.service_code] || purchase.service_code)}</span><span class="admin-cell-subtitle">${content}</span><span class="admin-cell-subtitle">Mã ${escapeAdminHtml(purchase.reference)} · ${Number(purchase.duration_units)} đơn vị</span></td><td><span class="admin-cell-title">${escapeAdminHtml(buyer.full_name || buyer.username || 'Người dùng')}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(buyer.username || '—')} · ${escapeAdminHtml(buyer.phone || buyer.email || '')}</span></td><td><span class="admin-cell-price">${escapeAdminHtml(PatuhiApp.formatPrice(purchase.amount))}</span></td><td><span class="admin-status ${tone}">${statusLabel}</span></td><td>${adminDate(purchase.created_at || purchase.createdAt)}</td><td><div class="admin-row-actions">${actions}</div></td></tr>`;
  }));
}

async function refreshAdmin() {
  const button = document.getElementById('admin-refresh');
  button.disabled = true;
  button.querySelector('i').classList.add('admin-spin');
  try { await Promise.all([loadDashboardStats(), loadActiveAdminView()]); }
  finally { button.disabled = false; button.querySelector('i').classList.remove('admin-spin'); }
}

function renderOverviewPlaceholders() {
  ['overview-products-container', 'admin-priority-list', 'admin-category-chart', 'admin-status-chart'].forEach((id) => {
    document.getElementById(id).innerHTML = adminLoading();
  });
}

async function loadDashboardStats() {
  adminState.requests.stats?.abort();
  const controller = new AbortController();
  adminState.requests.stats = controller;
  try {
    const json = await adminRequest('/api/admin/dashboard/stats', { signal: controller.signal });
    if (controller.signal.aborted) return;
    adminState.stats = json.data;
    const { users, products, reports, comments = {} } = json.data;
    const values = {
      'stat-total-users': adminNumber.format(users.total), 'stat-active-users': `${adminNumber.format(users.active)} hoạt động`, 'stat-locked-users': `${adminNumber.format(users.locked)} bị khóa`,
      'stat-total-products': adminNumber.format(products.total), 'stat-approved-products': `${adminNumber.format(products.approved)} đã duyệt`, 'stat-sold-products': `${adminNumber.format(products.sold)} đã bán`,
      'stat-pending-products': adminNumber.format(products.pending), 'badge-pending-count': adminNumber.format(products.pending),
      'stat-total-reports': adminNumber.format(reports.total), 'stat-pending-reports': `${adminNumber.format(reports.pending)} báo cáo chờ xử lý`,
      'badge-pending-reports': adminNumber.format(reports.pending), 'badge-pending-comments': adminNumber.format(comments.pending || 0)
    };
    Object.entries(values).forEach(([id, value]) => { document.getElementById(id).textContent = value; });
    document.getElementById('dashboard-feedback').classList.add('d-none');
    document.getElementById('admin-last-updated').textContent = `Cập nhật lúc ${new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
    renderAdminCharts();
    if (adminState.tab === 'categories' && adminState.cache.categories) renderAdminCategories();
  } catch (error) {
    if (error.name === 'AbortError') return;
    const feedback = document.getElementById('dashboard-feedback');
    feedback.innerHTML = `<i class="bi bi-exclamation-circle" aria-hidden="true"></i><span>${escapeAdminHtml(error.message)}</span><button class="admin-text-button" data-retry-tab="stats">Thử lại</button>`;
    feedback.classList.remove('d-none');
    document.getElementById('admin-last-updated').textContent = 'Chưa cập nhật được thống kê';
    if (!adminState.stats) {
      ['admin-priority-list', 'admin-category-chart'].forEach((id) => {
        document.getElementById(id).innerHTML = adminEmpty('Chưa có dữ liệu thống kê', 'Bấm “Thử lại” để kết nối lại dữ liệu.', 'bi-bar-chart', '', true);
      });
    }
  }
}

function renderAdminCharts() {
  const { products, reports, comments = {} } = adminState.stats;
  const tasks = [
    { tab: 'pending', status: 'pending', label: 'Tin đăng chờ duyệt', description: 'Kiểm tra và đưa tin lên sàn', icon: 'bi-bag-check', count: products.pending, tone: 'tone-amber' },
    { tab: 'reports', status: 'pending', label: 'Báo cáo vi phạm', description: 'Xem xét phản ánh từ cộng đồng', icon: 'bi-flag', count: reports.pending, tone: 'tone-rose' },
    { tab: 'comments', status: 'PENDING', label: 'Bình luận chờ duyệt', description: 'Giữ cuộc trò chuyện hữu ích', icon: 'bi-chat-square-text', count: comments.pending || 0, tone: 'tone-blue' }
  ];
  document.getElementById('admin-priority-list').innerHTML = tasks.map((task) => `<button class="admin-priority-item" data-admin-tab="${task.tab}" data-status="${task.status}"><span class="admin-stat-icon ${task.tone}"><i class="bi ${task.icon}" aria-hidden="true"></i></span><span><strong>${task.label}</strong><small>${task.description}</small></span><b>${adminNumber.format(task.count)}</b><i class="bi bi-chevron-right" aria-hidden="true"></i></button>`).join('');

  const categories = [...(products.byCategory || [])].sort((a, b) => b.count - a.count).slice(0, 5);
  const max = Math.max(1, ...categories.map((category) => Number(category.count)));
  document.getElementById('admin-category-chart').innerHTML = categories.length
    ? categories.map((category) => `<div class="admin-chart-row"><div class="admin-chart-label"><span>${escapeAdminHtml(category.name)}</span><strong>${adminNumber.format(category.count)} tin</strong></div><div class="admin-chart-track" role="meter" aria-label="${escapeAdminHtml(category.name)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Number(category.count) || 0}"><span style="width:${Math.max(0, Number(category.count) / max * 100)}%"></span></div></div>`).join('')
    : adminEmpty('Chưa có danh mục', 'Thêm danh mục để bắt đầu tổ chức sản phẩm.', 'bi-collection', '<button class="admin-text-button" data-admin-tab="categories">Quản lý danh mục <i class="bi bi-arrow-right"></i></button>', true);
}

function applyProductStatusDates(event) {
  event.preventDefault();
  const from = document.getElementById('product-status-from-date');
  const to = document.getElementById('product-status-to-date');
  const feedback = document.getElementById('product-status-date-error');
  from.setCustomValidity('');
  to.setCustomValidity('');
  let invalid = !from.checkValidity() ? from : !to.checkValidity() ? to : null;
  let message = invalid ? 'Vui lòng nhập ngày, tháng, năm hợp lệ.' : '';
  if (!invalid && from.value && to.value && from.value > to.value) {
    invalid = to;
    message = 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
  }
  feedback.textContent = message;
  feedback.hidden = !message;
  if (invalid) {
    invalid.setCustomValidity(message);
    invalid.reportValidity();
    return;
  }
  adminState.statusDateRange = { from_date: from.value, to_date: to.value };
  syncAdminUrl(true);
  return loadProductStatusStats();
}

function resetProductStatusDates() {
  ['product-status-from-date', 'product-status-to-date'].forEach(id => {
    const field = document.getElementById(id);
    field.value = '';
    field.setCustomValidity('');
  });
  document.getElementById('product-status-date-error').hidden = true;
  adminState.statusDateRange = { from_date: '', to_date: '' };
  syncAdminUrl(true);
  return loadProductStatusStats();
}

async function loadProductStatusStats() {
  adminState.requests.productStatus?.abort();
  const controller = new AbortController();
  adminState.requests.productStatus = controller;
  const range = { ...adminState.statusDateRange };
  const params = new URLSearchParams();
  Object.entries(range).forEach(([key, value]) => { if (value) params.set(key, value); });
  const chart = document.getElementById('admin-status-chart');
  const button = document.getElementById('product-status-apply');
  chart.setAttribute('aria-busy', 'true');
  chart.innerHTML = adminLoading('Đang tổng hợp tin đăng...');
  document.getElementById('product-status-range').textContent = 'Đang tải dữ liệu...';
  button.disabled = true;
  try {
    const json = await adminRequest(`/api/admin/dashboard/product-status?${params}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    renderProductStatusChart(json.data.products, range);
  } catch (error) {
    if (error.name === 'AbortError') return;
    chart.innerHTML = adminEmpty('Chưa thể tải thống kê', error.message, 'bi-wifi-off', '<button class="btn admin-btn-secondary" data-retry-tab="product-status">Thử lại</button>', true);
    document.getElementById('product-status-range').textContent = 'Chưa tải được dữ liệu trong khoảng ngày đã chọn.';
  } finally {
    if (adminState.requests.productStatus === controller) {
      chart.setAttribute('aria-busy', 'false');
      button.disabled = false;
    }
  }
}

function renderProductStatusChart(products, range) {
  const formatDate = value => value.split('-').reverse().join('/');
  const label = range.from_date && range.to_date ? `Từ ${formatDate(range.from_date)} đến ${formatDate(range.to_date)}`
    : range.from_date ? `Từ ${formatDate(range.from_date)} trở đi`
      : range.to_date ? `Đến hết ${formatDate(range.to_date)}` : 'Toàn bộ thời gian';
  document.getElementById('product-status-range').textContent = `${label} · ${adminNumber.format(products.total)} tin đăng`;
  const hidden = products.hidden ?? Math.max(0, products.total - products.approved - products.pending - products.sold - products.rejected);
  const segments = [
    { status: 'approved', label: 'Đã duyệt', count: products.approved, color: '#93b4a2' },
    { status: 'pending', label: 'Chờ duyệt', count: products.pending, color: '#e8b76c' },
    { status: 'sold', label: 'Đã bán', count: products.sold, color: '#9eafd0' },
    { status: 'rejected', label: 'Từ chối', count: products.rejected, color: '#d7a2ab' },
    { status: 'hidden', label: 'Đã ẩn', count: hidden, color: '#d4d9e3' }
  ];
  let position = 0;
  const gradient = segments.map((segment) => {
    const start = position;
    position += Number(segment.count) / Math.max(1, Number(products.total)) * 100;
    return `${segment.color} ${start}% ${position}%`;
  }).join(',');
  document.getElementById('admin-status-chart').innerHTML = `<div class="admin-donut" role="img" aria-label="Tổng cộng ${Number(products.total)} tin đăng. Chi tiết theo trạng thái ở bên cạnh." style="background:${products.total ? `conic-gradient(${gradient})` : '#f0f2f6'}"><div class="admin-donut-label"><strong>${adminNumber.format(products.total)}</strong><span>Tổng tin đăng</span></div></div><div class="admin-chart-legend">${segments.map((segment) => `<button class="admin-legend-item" data-admin-tab="pending" data-status="${segment.status}" data-from-date="${escapeAdminHtml(range.from_date)}" data-to-date="${escapeAdminHtml(range.to_date)}"><span style="background:${segment.color}"></span><span>${segment.label}</span><strong>${adminNumber.format(segment.count)}</strong></button>`).join('')}</div>`;
}

async function loadOverviewProducts() {
  const container = document.getElementById('overview-products-container');
  adminState.requests.overview?.abort();
  const controller = new AbortController();
  adminState.requests.overview = controller;
  container.innerHTML = adminLoading('Đang tải tin đăng mới...');
  try {
    const json = await adminRequest('/api/admin/products?status=pending&limit=4&page=1', { signal: controller.signal });
    if (controller.signal.aborted) return;
    const products = json.data.products || [];
    adminState.cache.overview = products;
    container.innerHTML = products.length ? `<div class="admin-recent-list">${products.map((product) => `<div class="admin-recent-item">${adminThumbnail(product)}<div class="admin-recent-info"><a href="/product/${Number(product.id)}" target="_blank" rel="noopener">${escapeAdminHtml(product.title)}</a><small>${escapeAdminHtml(product.category?.name || 'Chưa phân loại')} · ${escapeAdminHtml(product.seller?.full_name || product.seller?.username || 'Người bán')}</small></div><span class="admin-recent-price">${escapeAdminHtml(PatuhiApp.formatPrice(product.price))}</span><div class="admin-recent-action"><button class="admin-icon-button" data-action="approve-product" data-id="${Number(product.id)}" title="Duyệt tin đăng" aria-label="Duyệt tin ${escapeAdminHtml(product.title)}"><i class="bi bi-check-lg" aria-hidden="true"></i></button><button class="admin-icon-button reject" data-action="reject-product" data-id="${Number(product.id)}" title="Từ chối tin đăng" aria-label="Từ chối tin ${escapeAdminHtml(product.title)}"><i class="bi bi-x" aria-hidden="true"></i></button></div></div>`).join('')}</div>`
      : adminEmpty('Bạn đã xử lý hết tin chờ duyệt', 'Các tin đăng mới cần kiểm duyệt sẽ xuất hiện ở đây.', 'bi-check2-circle', '', true);
  } catch (error) {
    if (error.name !== 'AbortError') container.innerHTML = adminError(error.message, 'overview');
  }
}

function getAdminListParams(tab) {
  const params = new URLSearchParams({ page: adminState.pages[tab] || 1 });
  Object.entries(adminViews[tab].fields).forEach(([key, id]) => {
    const value = document.getElementById(id).value.trim();
    if (value) params.set(key, value);
  });
  return params;
}

async function loadAdminList(tab) {
  const view = adminViews[tab];
  const container = document.getElementById(view.container);
  clearTimeout(adminState.timers[tab]);
  adminState.requests[tab]?.abort();
  const controller = new AbortController();
  adminState.requests[tab] = controller;
  container.setAttribute('aria-busy', 'true');
  container.innerHTML = adminLoading();
  try {
    const params = getAdminListParams(tab);
    const json = await adminRequest(`/api/admin/${view.endpoint}?${params}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    const data = json.data;
    if (data.violationBanThreshold) adminState.violationBanThreshold = data.violationBanThreshold;
    const items = data[view.endpoint] || [];
    const lastPage = Math.max(1, Number(data.totalPages) || 1);
    if ((adminState.pages[tab] || 1) > lastPage) {
      adminState.pages[tab] = lastPage;
      if (adminState.tab === tab) syncAdminUrl(true);
      return loadAdminList(tab);
    }
    adminState.pages[tab] = Number(data.page) || 1;
    adminState.cache[tab] = items;
    document.getElementById(`${tab}-result-count`).textContent = adminNumber.format(data.total || 0);
    const renderers = { pending: renderAdminProducts, products: renderManagedProducts, users: renderAdminUsers, reports: renderAdminReports, comments: renderAdminComments };
    container.innerHTML = items.length ? renderers[tab](items) + renderAdminPagination(tab, data, items.length)
      : adminEmpty('Không có kết quả phù hợp', 'Thử đổi bộ lọc hoặc từ khóa để xem các nội dung khác.', 'bi-search', `<button class="btn admin-btn-secondary" data-reset-tab="${tab}"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>Đặt lại bộ lọc</button>`);
  } catch (error) {
    if (error.name !== 'AbortError') {
      container.innerHTML = adminError(error.message, tab);
      document.getElementById(`${tab}-result-count`).textContent = '—';
    }
  } finally {
    if (adminState.requests[tab] === controller) container.setAttribute('aria-busy', 'false');
  }
}

function adminTable(headers, rows, className = '') {
  const labelledRows = rows.map((row) => {
    let column = 0;
    return row.replace(/<td(?=[\s>])/g, () => `<td data-label="${escapeAdminHtml(headers[column++])}"`);
  });
  return `<div class="admin-table-wrap" tabindex="0" role="region" aria-label="Bảng dữ liệu"><table class="admin-table ${className}"><thead><tr>${headers.map((header) => `<th scope="col">${header}</th>`).join('')}</tr></thead><tbody>${labelledRows.join('')}</tbody></table></div>`;
}

function renderAdminProducts(products) {
  return adminTable(['Tin đăng', 'Người bán', 'Giá bán', 'Trạng thái', 'Ngày đăng', 'Thao tác'], products.map((product) => {
    const id = Number(product.id);
    return `<tr><td><div class="admin-cell-product">${adminThumbnail(product)}<div class="admin-cell-copy"><a class="admin-cell-title" href="/product/${id}" target="_blank" rel="noopener" title="${escapeAdminHtml(product.title)}">${escapeAdminHtml(product.title)}</a><span class="admin-cell-subtitle">#${id} · ${escapeAdminHtml(product.category?.name || 'Chưa phân loại')}</span></div></div></td><td><span class="admin-cell-title">${escapeAdminHtml(product.seller?.full_name || 'Người bán')}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(product.seller?.username || '—')}</span></td><td><span class="admin-cell-price">${escapeAdminHtml(PatuhiApp.formatPrice(product.price))}</span></td><td>${adminBadge(product.status)}</td><td>${adminDate(product.created_at || product.createdAt)}</td><td><div class="admin-row-actions"><a class="admin-icon-button" href="/product/${id}" target="_blank" rel="noopener" title="Xem tin đăng" aria-label="Xem tin đăng"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i></a>${['pending', 'rejected'].includes(product.status) ? `<button class="btn admin-btn-success" data-action="approve-product" data-id="${id}"><i class="bi bi-check-lg" aria-hidden="true"></i>Duyệt</button>` : ''}${['pending', 'approved'].includes(product.status) ? `<button class="btn admin-btn-reject" data-action="reject-product" data-id="${id}"><i class="bi bi-x" aria-hidden="true"></i>Từ chối</button>` : ''}</div></td></tr>`;
  }));
}

function renderAdminUsers(users) {
  return adminTable(['Người dùng', 'Liên hệ', 'Vai trò', 'Trạng thái', 'Tham gia', 'Thao tác'], users.map((user) => {
    const id = Number(user.id);
    const ownAccount = id === Number(adminState.user.id);
    return `<tr data-user-id="${id}"><td><button type="button" class="admin-cell-user admin-profile-button" data-action="user-profile" data-id="${id}" aria-label="Xem hồ sơ ${escapeAdminHtml(user.full_name || user.username)}">${adminAvatar(user)}<span class="admin-cell-copy"><span class="admin-cell-title">${escapeAdminHtml(user.full_name || user.username)}${ownAccount ? '<span class="admin-self-tag">Bạn</span>' : ''}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(user.username)}</span></span></button></td><td class="admin-cell-contact"><a href="mailto:${escapeAdminHtml(user.email)}">${escapeAdminHtml(user.email)}</a><small>${escapeAdminHtml(user.phone || 'Chưa có số điện thoại')}</small></td><td><span class="admin-role ${user.role === 'admin' ? 'is-admin' : ''}">${adminRoleNames[user.role] || 'Khách'}</span></td><td>${adminBadge(user.status)}${user.role !== 'admin' ? `<span class="admin-cell-subtitle">${adminNumber.format(user.removed_violations_count || 0)} / ${adminNumber.format(adminState.violationBanThreshold)} bài vi phạm</span>` : ''}</td><td>${adminDate(user.created_at || user.createdAt)}</td><td><div class="admin-row-actions"><button type="button" class="admin-icon-button" data-action="user-profile" data-id="${id}" title="Xem hồ sơ" aria-label="Xem hồ sơ"><i class="bi bi-eye" aria-hidden="true"></i></button>${ownAccount ? '<span class="admin-cell-subtitle">Tài khoản của bạn</span>' : `<button class="btn ${user.status === 'active' ? 'admin-btn-reject' : 'admin-btn-success'}" data-action="user-status" data-id="${id}"><i class="bi ${user.status === 'active' ? 'bi-lock' : 'bi-unlock'}" aria-hidden="true"></i>${user.status === 'active' ? 'Khóa' : 'Mở khóa'}</button><button class="btn admin-btn-secondary" data-action="user-role" data-id="${id}"><i class="bi bi-person-gear" aria-hidden="true"></i>Vai trò</button>`}</div></td></tr>`;
  }));
}

function renderManagedProducts(products) {
  return adminTable(['Sản phẩm', 'Người đăng', 'Giá bán', 'Trạng thái', 'Ngày đăng', 'Quản lý'], products.map((product) => {
    const id = Number(product.id);
    const seller = product.seller || {};
    return `<tr><td><div class="admin-cell-product">${adminThumbnail(product)}<div class="admin-cell-copy"><a class="admin-cell-title" href="/product/${id}" target="_blank" rel="noopener" title="${escapeAdminHtml(product.title)}">${escapeAdminHtml(product.title)}</a><span class="admin-cell-subtitle">#${id} · ${escapeAdminHtml(product.category?.name || 'Chưa phân loại')}</span></div></div></td><td>${seller.id ? `<button type="button" class="admin-profile-button" data-action="user-profile" data-id="${Number(seller.id)}"><span class="admin-cell-title">${escapeAdminHtml(seller.full_name || seller.username)}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(seller.username)}</span></button>` : '<span class="admin-cell-subtitle">Không có thông tin</span>'}</td><td><span class="admin-cell-price">${escapeAdminHtml(PatuhiApp.formatPrice(product.price))}</span></td><td>${adminBadge(product.status)}</td><td>${adminDate(product.created_at || product.createdAt)}</td><td><div class="admin-row-actions"><a class="btn admin-btn-secondary" href="/post?edit=${id}" target="_blank" rel="noopener" aria-label="Sửa sản phẩm ${escapeAdminHtml(product.title)}"><i class="bi bi-pencil" aria-hidden="true"></i>Sửa</a><button type="button" class="btn admin-btn-secondary" data-action="product-status" data-id="${id}"><i class="bi bi-sliders" aria-hidden="true"></i>Trạng thái</button><button type="button" class="admin-icon-button danger" data-action="delete-product" data-id="${id}" title="Xóa sản phẩm" aria-label="Xóa sản phẩm ${escapeAdminHtml(product.title)}"><i class="bi bi-trash3" aria-hidden="true"></i></button></div></td></tr>`;
  }), 'admin-managed-products-table');
}

async function openUserProfile(id) {
  const modal = document.getElementById('userProfileModal');
  const container = document.getElementById('user-profile-body');
  adminState.requests.profile?.abort();
  const controller = new AbortController();
  adminState.requests.profile = controller;
  container.setAttribute('aria-busy', 'true');
  container.innerHTML = adminLoading('Đang tải hồ sơ người dùng...');
  bootstrap.Modal.getOrCreateInstance(modal).show();
  try {
    const json = await adminRequest(`/api/admin/users/${id}/profile`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    renderUserProfile(json.data);
  } catch (error) {
    if (error.name !== 'AbortError') container.innerHTML = adminEmpty('Chưa thể xem hồ sơ', error.message, 'bi-person-exclamation', `<button type="button" class="btn admin-btn-secondary" data-action="user-profile" data-id="${Number(id)}"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i>Thử lại</button>`);
  } finally {
    if (adminState.requests.profile === controller) container.setAttribute('aria-busy', 'false');
  }
}

function renderUserProfile({ user, stats, products, violationBanThreshold }) {
  const name = user.full_name || user.username;
  const date = user.created_at || user.createdAt;
  const created = date && !Number.isNaN(new Date(date).getTime()) ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(new Date(date)) : 'Chưa có thông tin';
  const id = Number(user.id);
  const recentProducts = products.length ? `<div class="admin-profile-products">${products.map((product) => `<a class="admin-profile-product" href="/product/${Number(product.id)}" target="_blank" rel="noopener">${adminThumbnail(product)}<span class="admin-cell-copy"><strong>${escapeAdminHtml(product.title)}</strong><small>${escapeAdminHtml(PatuhiApp.formatPrice(product.price))} · ${escapeAdminHtml(product.category?.name || 'Chưa phân loại')}</small></span>${adminBadge(product.status)}<i class="bi bi-arrow-up-right" aria-hidden="true"></i></a>`).join('')}</div>`
    : adminEmpty('Người dùng chưa đăng sản phẩm', 'Các sản phẩm mới nhất của người dùng sẽ hiển thị tại đây.', 'bi-box-seam', '', true);
  document.getElementById('user-profile-body').innerHTML = `
    <div class="admin-profile-hero">${adminAvatar(user, true)}<div><h3>${escapeAdminHtml(name)}</h3><p>@${escapeAdminHtml(user.username)} <span>· Mã #${id}</span></p><div class="admin-profile-badges"><span class="admin-role ${user.role === 'admin' ? 'is-admin' : ''}">${adminRoleNames[user.role] || 'Khách'}</span>${adminBadge(user.status)}</div></div></div>
    <div class="admin-profile-stats"><div><strong>${adminNumber.format(stats.products)}</strong><span>Sản phẩm đã đăng</span></div><div><strong>${adminNumber.format(user.removed_violations_count || 0)} / ${adminNumber.format(violationBanThreshold)}</strong><span>Bài vi phạm / Ngưỡng khóa</span></div><div><strong>${adminNumber.format(stats.comments)}</strong><span>Bình luận</span></div><div><strong>${adminNumber.format(stats.reports)}</strong><span>Báo cáo đã gửi</span></div></div>
    <dl class="admin-profile-meta"><div><dt><i class="bi bi-envelope" aria-hidden="true"></i>Email</dt><dd>${user.email ? `<a href="mailto:${escapeAdminHtml(user.email)}">${escapeAdminHtml(user.email)}</a>` : 'Chưa cung cấp'}</dd></div><div><dt><i class="bi bi-telephone" aria-hidden="true"></i>Số điện thoại</dt><dd>${escapeAdminHtml(user.phone || 'Chưa cung cấp')}</dd></div><div><dt><i class="bi bi-calendar3" aria-hidden="true"></i>Ngày tham gia</dt><dd>${escapeAdminHtml(created)}</dd></div><div><dt><i class="bi bi-clock-history" aria-hidden="true"></i>Hoạt động gần nhất</dt><dd>${user.last_active_at ? adminDate(user.last_active_at) : 'Chưa có thông tin'}</dd></div></dl>
    <div class="admin-profile-section-heading"><h3>Sản phẩm gần đây</h3><span>${products.length ? `${products.length} / ${adminNumber.format(stats.products)} sản phẩm` : 'Chưa có sản phẩm'}</span></div>${recentProducts}
    <a href="/profile?profile=${id}" target="_blank" rel="noopener" class="btn admin-btn-secondary admin-profile-public-link"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>Xem hồ sơ công khai</a>`;
}

function renderAdminReports(reports) {
  return adminTable(['Báo cáo / Tin đăng', 'Người báo cáo', 'Nội dung phản ánh', 'Trạng thái', 'Ghi chú xử lý', 'Thao tác'], reports.map((report) => {
    const id = Number(report.id);
    return `<tr><td>${report.product ? `<a href="/product/${Number(report.product.id)}" target="_blank" rel="noopener" class="admin-cell-title" title="${escapeAdminHtml(report.product.title)}">${escapeAdminHtml(report.product.title)}</a>` : '<span class="admin-cell-title">Tin đăng đã được gỡ</span>'}<span class="admin-cell-subtitle">Báo cáo #${id} · ${adminDate(report.created_at || report.createdAt)}</span></td><td><span class="admin-cell-title">${escapeAdminHtml(report.reporter?.full_name || 'Người dùng')}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(report.reporter?.username || '—')}</span></td><td><span class="admin-cell-reason">${escapeAdminHtml(adminReasons[report.reason] || report.reason)}</span><span class="admin-cell-note">${escapeAdminHtml(report.description || 'Không có mô tả bổ sung.')}</span></td><td>${adminBadge(report.status, true)}</td><td><span class="admin-cell-note">${escapeAdminHtml(report.admin_note || 'Chưa có ghi chú')}</span></td><td><div class="admin-row-actions"><button class="btn admin-btn-secondary" data-action="process-report" data-id="${id}"><i class="bi ${['pending', 'reviewed'].includes(report.status) ? 'bi-shield-check' : 'bi-eye'}" aria-hidden="true"></i>${['pending', 'reviewed'].includes(report.status) ? 'Xử lý' : 'Chi tiết'}</button></div></td></tr>`;
  }));
}

function renderAdminComments(comments) {
  return adminTable(['Sản phẩm', 'Người bình luận', 'Nội dung', 'Trạng thái', 'Thời gian', 'Thao tác'], comments.map((comment) => {
    const id = Number(comment.id);
    const product = comment.product || {};
    const user = comment.user || {};
    const parentContext = comment.parent_id ? `<span class="admin-cell-subtitle">Trả lời bình luận #${Number(comment.parent_id)}</span><span class="admin-cell-note">${escapeAdminHtml(comment.parent?.content || 'Bình luận gốc không còn tồn tại.')}</span>` : '';
    return `<tr><td><div class="admin-cell-product">${adminThumbnail(product)}<div class="admin-cell-copy">${product.id ? `<a href="/product/${Number(product.id)}#product-comments" target="_blank" rel="noopener" class="admin-cell-title">${escapeAdminHtml(product.title)}</a>` : '<span class="admin-cell-title">Tin đăng đã được gỡ</span>'}<span class="admin-cell-subtitle">${comment.parent_id ? 'Câu trả lời' : 'Bình luận'} #${id}</span></div></div></td><td><div class="admin-cell-user">${adminAvatar(user)}<div><span class="admin-cell-title">${escapeAdminHtml(user.full_name || user.username || 'Người dùng')}</span><span class="admin-cell-subtitle">@${escapeAdminHtml(user.username || '—')}</span></div></div></td><td class="admin-comment-content">${parentContext}<span class="admin-cell-note">${escapeAdminHtml(comment.content)}</span>${comment.rating ? `<span class="admin-rating"><i class="bi bi-star-fill" aria-hidden="true"></i>${Number(comment.rating)}/5</span>` : ''}</td><td>${adminBadge(comment.status)}</td><td>${adminDate(comment.created_at || comment.createdAt)}</td><td><div class="admin-row-actions"><button class="admin-icon-button" data-action="detail-comment" data-id="${id}" title="Xem chi tiết" aria-label="Xem chi tiết bình luận"><i class="bi bi-eye" aria-hidden="true"></i></button>${comment.status !== 'APPROVED' ? `<button class="btn admin-btn-success" data-action="approve-comment" data-id="${id}" title="Duyệt bình luận" aria-label="Duyệt bình luận"><i class="bi bi-check-lg" aria-hidden="true"></i></button>` : ''}${comment.status !== 'REJECTED' ? `<button class="btn admin-btn-reject" data-action="reject-comment" data-id="${id}" title="Từ chối bình luận" aria-label="Từ chối bình luận"><i class="bi bi-x-lg" aria-hidden="true"></i></button>` : ''}<button class="admin-icon-button danger" data-action="delete-comment" data-id="${id}" title="Xóa bình luận" aria-label="Xóa bình luận"><i class="bi bi-trash3" aria-hidden="true"></i></button></div></td></tr>`;
  }), 'admin-comments-table');
}

function renderAdminPagination(tab, data, count) {
  const page = Number(data.page) || 1;
  const totalPages = Math.max(1, Number(data.totalPages) || 1);
  const limit = Number(document.getElementById(adminViews[tab].fields.limit).value);
  const start = (page - 1) * limit + 1;
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, totalPages])].filter((number) => number > 0 && number <= totalPages).sort((a, b) => a - b);
  const pageButton = (number, label, disabled = false, extra = '') => `<button class="admin-page-button ${extra}" data-page="${number}" data-page-tab="${tab}" ${disabled ? 'disabled' : ''} aria-label="${number < page ? 'Trang trước' : number > page ? 'Trang sau' : 'Trang hiện tại'} ${number}" ${number === page ? 'aria-current="page"' : ''}>${label}</button>`;
  return `<div class="admin-pagination"><span class="admin-pagination-info">Hiển thị <strong>${adminNumber.format(start)}–${adminNumber.format(start + count - 1)}</strong> trong <strong>${adminNumber.format(data.total)}</strong> kết quả</span><nav class="admin-page-buttons" aria-label="Phân trang">${pageButton(page - 1, '<i class="bi bi-chevron-left" aria-hidden="true"></i>', page === 1)}${pageNumbers.map((number, index) => `${index && number - pageNumbers[index - 1] > 1 ? '<span class="admin-page-ellipsis">…</span>' : ''}${pageButton(number, number, false, number === page ? 'active' : '')}`).join('')}${pageButton(page + 1, '<i class="bi bi-chevron-right" aria-hidden="true"></i>', page === totalPages)}</nav></div>`;
}

async function loadAdminCategories() {
  const container = document.getElementById('admin-categories-container');
  adminState.requests.categories?.abort();
  const controller = new AbortController();
  adminState.requests.categories = controller;
  container.setAttribute('aria-busy', 'true');
  container.innerHTML = adminLoading('Đang tải danh mục...');
  try {
    const json = await adminRequest('/api/categories', { signal: controller.signal });
    if (controller.signal.aborted) return;
    adminState.cache.categories = json.data.categories || [];
    renderAdminCategories();
  } catch (error) {
    if (error.name !== 'AbortError') container.innerHTML = adminError(error.message, 'categories');
  } finally {
    if (adminState.requests.categories === controller) container.setAttribute('aria-busy', 'false');
  }
}

function adminCategoryIcon(value) { return /^bi-[a-z0-9-]+$/.test(value || '') ? value : 'bi-grid'; }

function renderAdminCategories() {
  const q = document.getElementById('admin-search-category').value.trim().toLocaleLowerCase('vi');
  const categories = (adminState.cache.categories || []).filter((category) => `${category.name} ${category.description || ''}`.toLocaleLowerCase('vi').includes(q));
  document.getElementById('categories-result-count').textContent = adminNumber.format(categories.length);
  document.getElementById('admin-categories-container').innerHTML = categories.length ? categories.map((category, index) => {
    const count = adminState.stats?.products.byCategory?.find((item) => Number(item.id) === Number(category.id))?.count;
    return `<article class="admin-category-card"><div class="admin-category-card-top"><span class="admin-category-icon ${adminTones[index % 4]}"><i class="bi ${adminCategoryIcon(category.icon)}" aria-hidden="true"></i></span><span class="admin-category-id">#${Number(category.id)}</span></div><h3>${escapeAdminHtml(category.name)}</h3><p>${escapeAdminHtml(category.description || 'Chưa có mô tả cho danh mục này.')}</p><div class="admin-category-card-footer"><span>${count === undefined ? 'Danh mục sản phẩm' : `${adminNumber.format(count)} tin đăng`}</span><div class="admin-row-actions"><button class="admin-text-button" data-action="edit-category" data-id="${Number(category.id)}"><i class="bi bi-pencil" aria-hidden="true"></i>Chỉnh sửa</button><button class="admin-icon-button danger" data-action="delete-category" data-id="${Number(category.id)}" title="Xóa danh mục" aria-label="Xóa danh mục ${escapeAdminHtml(category.name)}"><i class="bi bi-trash3" aria-hidden="true"></i></button></div></div></article>`;
  }).join('') : adminEmpty(q ? 'Không tìm thấy danh mục' : 'Bắt đầu với danh mục đầu tiên', q ? 'Thử tìm với tên khác hoặc xóa từ khóa tìm kiếm.' : 'Tạo danh mục để người mua dễ tìm kiếm sản phẩm.', 'bi-collection');
}

function openCategoryModal(category = null) {
  const form = document.getElementById('category-form');
  form.reset();
  document.getElementById('cat-name').setCustomValidity('');
  document.getElementById('category-error').classList.add('d-none');
  document.getElementById('catModalTitle').textContent = category ? 'Chỉnh sửa danh mục' : 'Thêm danh mục';
  document.getElementById('cat-id').value = category?.id || '';
  document.getElementById('cat-name').value = category?.name || '';
  const icon = adminCategoryIcon(category?.icon);
  const select = document.getElementById('cat-icon');
  select.querySelectorAll('[data-custom-icon]').forEach((option) => option.remove());
  if (![...select.options].some((option) => option.value === icon)) {
    const option = new Option('Biểu tượng hiện tại', icon);
    option.dataset.customIcon = 'true';
    select.add(option);
  }
  select.value = icon;
  document.getElementById('cat-description').value = category?.description || '';
  updateCategoryPreview();
  const modal = document.getElementById('categoryModal');
  modal.addEventListener('shown.bs.modal', () => document.getElementById('cat-name').focus(), { once: true });
  bootstrap.Modal.getOrCreateInstance(modal).show();
}

function updateCategoryPreview() {
  document.getElementById('cat-icon-preview').className = `bi ${adminCategoryIcon(document.getElementById('cat-icon').value)}`;
  document.getElementById('cat-name-preview').textContent = document.getElementById('cat-name').value.trim() || 'Danh mục mới';
}

function setAdminFormBusy(form, busy) {
  form.dataset.busy = String(busy);
  form.querySelectorAll('button, input, select, textarea').forEach((field) => { field.disabled = busy; });
  const submit = form.querySelector('[type="submit"]');
  if (busy) {
    submit.dataset.idleLabel = submit.innerHTML;
    submit.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>Đang xử lý...';
  } else if (submit.dataset.idleLabel) {
    submit.innerHTML = submit.dataset.idleLabel;
    delete submit.dataset.idleLabel;
  }
}

async function handleSaveCategory(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.busy === 'true') return;
  const nameInput = document.getElementById('cat-name');
  nameInput.setCustomValidity(nameInput.value.trim() ? '' : 'Vui lòng nhập tên danh mục.');
  if (!form.reportValidity()) return;
  const id = document.getElementById('cat-id').value;
  const body = { name: nameInput.value.trim(), icon: document.getElementById('cat-icon').value, description: document.getElementById('cat-description').value.trim() };
  const errorElement = document.getElementById('category-error');
  errorElement.classList.add('d-none');
  setAdminFormBusy(form, true);
  try {
    const json = await adminRequest(id ? `/api/admin/categories/${id}` : '/api/admin/categories', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
    setAdminFormBusy(form, false);
    bootstrap.Modal.getInstance(document.getElementById('categoryModal')).hide();
    adminToast(json.message);
    await Promise.all([loadAdminCategories(), loadDashboardStats()]);
  } catch (error) {
    errorElement.textContent = error.message;
    errorElement.classList.remove('d-none');
  } finally { setAdminFormBusy(form, false); }
}

function openAdminAction(config) {
  adminState.action = config;
  const form = document.getElementById('admin-action-form');
  form.reset();
  document.getElementById('admin-action-error').classList.add('d-none');
  document.getElementById('admin-action-title').textContent = config.title;
  document.getElementById('admin-action-description').textContent = config.description;
  document.getElementById('admin-action-icon').className = `admin-action-icon ${config.danger ? 'tone-rose' : 'tone-amber'}`;
  document.getElementById('admin-action-icon').innerHTML = `<i class="bi ${config.icon || 'bi-shield-check'}" aria-hidden="true"></i>`;
  const button = document.getElementById('admin-action-confirm');
  button.className = `btn ${config.danger ? 'admin-btn-danger' : 'admin-btn-primary'}`;
  button.textContent = config.label || 'Xác nhận';
  button.classList.toggle('d-none', Boolean(config.readonly));
  document.getElementById('admin-action-note-group').classList.toggle('d-none', !config.note);
  document.getElementById('admin-action-role-group').classList.toggle('d-none', !config.role);
  document.getElementById('admin-action-decision-group').classList.toggle('d-none', !config.decision);
  document.getElementById('admin-action-product-status-group').classList.toggle('d-none', !config.productStatus);
  document.getElementById('admin-action-product-status').value = config.productStatus || 'pending';
  document.getElementById('admin-action-role').value = config.role || 'member';
  const note = document.getElementById('admin-action-note');
  note.setCustomValidity('');
  note.required = Boolean(config.note?.required);
  note.maxLength = config.note?.maxLength || (config.note?.required ? 255 : 2000);
  note.value = config.note?.value || '';
  note.placeholder = config.note?.placeholder || 'Thêm ghi chú cho người gửi báo cáo...';
  document.getElementById('admin-action-note-label').textContent = config.note?.label || 'Ghi chú xử lý (tùy chọn)';
  const decision = document.getElementById('admin-action-decision');
  decision.querySelector('[value="resolved_hide"]').disabled = !config.hasProduct;
  decision.value = config.hasProduct ? 'resolved_hide' : 'resolved';
  if (config.productStatus) updateAdminProductStatusNote();
  const modal = document.getElementById('adminActionModal');
  modal.addEventListener('shown.bs.modal', () => {
    if (config.note?.required) note.focus();
    else if (!config.readonly) button.focus();
  }, { once: true });
  bootstrap.Modal.getOrCreateInstance(modal).show();
}

function updateAdminProductStatusNote() {
  if (!adminState.action?.productStatus) return;
  const rejected = document.getElementById('admin-action-product-status').value === 'rejected';
  document.getElementById('admin-action-note-group').classList.toggle('d-none', !rejected);
  document.getElementById('admin-action-note').required = rejected;
  document.getElementById('admin-action-note').setCustomValidity('');
  document.getElementById('admin-action-note-label').textContent = 'Lý do từ chối *';
}

async function submitAdminAction(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const config = adminState.action;
  if (form.dataset.busy === 'true' || !config || config.readonly) return;
  const note = document.getElementById('admin-action-note');
  note.setCustomValidity(note.required && !note.value.trim() ? 'Vui lòng nhập lý do từ chối.' : '');
  if (!form.reportValidity()) return;
  const values = { note: note.value.trim(), role: document.getElementById('admin-action-role').value, decision: document.getElementById('admin-action-decision').value, productStatus: document.getElementById('admin-action-product-status').value };
  const errorElement = document.getElementById('admin-action-error');
  errorElement.classList.add('d-none');
  setAdminFormBusy(form, true);
  try {
    const json = await config.submit(values);
    setAdminFormBusy(form, false);
    bootstrap.Modal.getInstance(document.getElementById('adminActionModal')).hide();
    adminToast(json.message);
    await Promise.all([loadDashboardStats(), loadActiveAdminView()]);
  } catch (error) {
    errorElement.textContent = error.message;
    errorElement.classList.remove('d-none');
  } finally { setAdminFormBusy(form, false); }
}

async function quickAdminAction(button, url, body) {
  const label = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>';
  try {
    const json = await adminRequest(url, { method: 'PATCH', body: JSON.stringify(body) });
    adminToast(json.message);
    await Promise.all([loadDashboardStats(), loadActiveAdminView()]);
  } catch (error) { adminToast(error.message, 'danger'); }
  finally { if (button.isConnected) { button.disabled = false; button.innerHTML = label; } }
}

function openCommentDetailModal(comment) {
  const user = comment.user || {};
  const product = comment.product || {};
  const parentContext = comment.parent_id ? `<span class="form-label">Trả lời bình luận #${Number(comment.parent_id)}</span><div class="admin-detail-content">${escapeAdminHtml(comment.parent?.content || 'Bình luận gốc không còn tồn tại.')}</div>` : '';
  document.getElementById('comment-detail-body').innerHTML = `<div class="admin-detail-user">${adminAvatar(user, true)}<div><strong>${escapeAdminHtml(user.full_name || user.username || 'Người dùng')}</strong><small>@${escapeAdminHtml(user.username || '—')}</small></div></div><dl class="admin-detail-meta"><div><dt>Thời gian gửi</dt><dd>${adminDate(comment.created_at || comment.createdAt)}</dd></div><div><dt>Trạng thái</dt><dd>${adminBadge(comment.status)}</dd></div><div><dt>Đánh giá</dt><dd>${comment.rating ? `<span class="admin-rating"><i class="bi bi-star-fill" aria-hidden="true"></i>${Number(comment.rating)}/5 sao</span>` : 'Không có đánh giá sao'}</dd></div><div><dt>Mã bình luận</dt><dd>#${Number(comment.id)}</dd></div></dl>${product.id ? `<a class="admin-detail-product" href="/product/${Number(product.id)}#product-comments" target="_blank" rel="noopener"><small>Sản phẩm được bình luận</small><strong>${escapeAdminHtml(product.title)} <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i></strong></a>` : '<p class="admin-cell-subtitle">Tin đăng đã được gỡ khỏi hệ thống.</p>'}${parentContext}<span class="form-label">Nội dung ${comment.parent_id ? 'trả lời' : 'bình luận'}</span><div class="admin-detail-content">${escapeAdminHtml(comment.content)}</div>`;
  bootstrap.Modal.getOrCreateInstance(document.getElementById('commentDetailModal')).show();
}

function resetAdminFilters(tab) {
  clearTimeout(adminState.timers[tab]);
  Object.values(adminViews[tab].fields || {}).forEach((id) => {
    const field = document.getElementById(id);
    field.value = field.tagName === 'SELECT' ? field.options[0].value : '';
  });
  adminState.pages[tab] = 1;
  syncAdminUrl(true);
  return tab === 'categories' ? renderAdminCategories() : loadAdminList(tab);
}

function handleAdminClick(event) {
  const editLink = event.target.closest('a[href^="/post?edit="]');
  if (editLink) {
    event.preventDefault();
    const id = new URL(editLink.href).searchParams.get('edit');
    if (!/^\d+$/.test(id || '')) return;
    const modal = document.getElementById('adminProductEditModal');
    modal.dataset.productId = id;
    modal.dataset.busy = 'false';
    modal.querySelector('.btn-close').disabled = false;
    document.getElementById('admin-product-edit-title').textContent = `Sửa sản phẩm #${id}`;
    document.getElementById('admin-product-edit-frame').src = `/post?edit=${id}&admin_popup=1`;
    bootstrap.Modal.getOrCreateInstance(modal).show(editLink);
    return;
  }
  const target = event.target.closest('button');
  if (!target) {
    const row = event.target.closest('tr[data-user-id]');
    if (row && !event.target.closest('a, input, select, textarea') && !window.getSelection().toString()) openUserProfile(Number(row.dataset.userId));
    return;
  }
  if (target.disabled) return;
  if (target.dataset.adminTab) {
    const tab = target.dataset.adminTab;
    if (target.dataset.status) {
      const fields = adminViews[tab].fields;
      document.getElementById(fields.status).value = target.dataset.status;
      if (fields.q) document.getElementById(fields.q).value = '';
      if (target.dataset.fromDate !== undefined) {
        document.getElementById(fields.from_date).value = target.dataset.fromDate;
        document.getElementById(fields.to_date).value = target.dataset.toDate;
      }
      adminState.pages[tab] = 1;
    }
    switchAdminTab(tab);
    return;
  }
  if (target.dataset.retryTab) {
    if (target.dataset.retryTab === 'stats') loadDashboardStats();
    else if (target.dataset.retryTab === 'product-status') loadProductStatusStats();
    else if (target.dataset.retryTab === 'overview') loadOverviewProducts();
    else if (target.dataset.retryTab === 'categories') loadAdminCategories();
    else if (target.dataset.retryTab === 'promotions') loadAdminPromotions();
    else if (target.dataset.retryTab === 'membership') loadAdminMembership();
    else loadAdminList(target.dataset.retryTab);
    return;
  }
  if (target.dataset.resetTab) { resetAdminFilters(target.dataset.resetTab); return; }
  if (target.dataset.pageTab) {
    const tab = target.dataset.pageTab;
    adminState.pages[tab] = Math.max(1, Number(target.dataset.page) || 1);
    syncAdminUrl();
    loadAdminList(tab);
    document.getElementById(`admin-tab-${tab}`).scrollIntoView({ block: 'start', behavior: 'instant' });
    return;
  }
  const action = target.dataset.action;
  const id = Number(target.dataset.id);
  if (!action || !id) return;
  if (action === 'approve-promotion' || action === 'reject-promotion') {
    const purchase = (adminState.cache.promotions || []).find(item => Number(item.id) === id);
    if (!purchase) return;
    const approving = action === 'approve-promotion';
    return openAdminAction({
      title: approving ? 'Xác nhận thanh toán dịch vụ' : 'Từ chối yêu cầu dịch vụ',
      description: `${purchase.reference} · ${PatuhiApp.formatPrice(purchase.amount)}\n${approving ? 'Chỉ tiếp tục sau khi đã đối soát khoản thanh toán.' : 'Nhập lý do để người gửi có thông tin.'}`,
      label: approving ? 'Đã nhận thanh toán' : 'Từ chối yêu cầu',
      danger: !approving,
      note: approving ? null : { required: true, label: 'Lý do từ chối *', maxLength: 500 },
      submit: ({ note }) => adminRequest(`/api/admin/promotions/${id}/review`, { method: 'PATCH', body: JSON.stringify({ action: approving ? 'approve' : 'reject', admin_note: note }) })
    });
  }
  if (action === 'user-profile') return openUserProfile(id);
  const find = (key) => (adminState.cache[key] || []).find((item) => Number(item.id) === id);
  if (action === 'product-status' || action === 'delete-product') {
    const product = find('products');
    if (!product) return;
    if (action === 'delete-product') return openAdminAction({ title: 'Xóa sản phẩm', description: `Bạn đang xóa sản phẩm “${product.title}”. Sản phẩm và hình ảnh của tin đăng sẽ được xóa khỏi hệ thống.\n\nTin đã bị báo cáo (chưa bị bác bỏ) sẽ tính 1 vi phạm. Đủ ${adminNumber.format(adminState.violationBanThreshold)} bài vi phạm bị gỡ/xóa, tài khoản người bán sẽ tự động bị khóa.`, label: 'Xóa sản phẩm', icon: 'bi-trash3', danger: true, submit: () => adminRequest(`/api/products/${id}`, { method: 'DELETE' }) });
    return openAdminAction({ title: 'Cập nhật trạng thái sản phẩm', description: product.title, label: 'Lưu trạng thái', icon: 'bi-sliders', productStatus: product.status, note: { value: product.rejection_reason || '', maxLength: 255, placeholder: 'Giải thích lý do từ chối sản phẩm...' }, submit: async ({ productStatus, note }) => {
      if (['approved', 'rejected'].includes(productStatus)) return adminRequest(`/api/admin/products/${id}/review`, { method: 'PATCH', body: JSON.stringify({ action: productStatus === 'approved' ? 'approve' : 'reject', rejection_reason: note }) });
      const json = await adminRequest(`/api/products/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: productStatus }) });
      return { ...json, message: 'Đã cập nhật trạng thái sản phẩm.' };
    } });
  }
  if (action === 'approve-product') return quickAdminAction(target, `/api/admin/products/${id}/review`, { action: 'approve' });
  if (action === 'reject-product') {
    const product = find('pending') || find('overview');
    return openAdminAction({ title: 'Từ chối tin đăng', description: product?.title || `Tin đăng #${id}`, label: 'Từ chối tin đăng', icon: 'bi-bag-x', danger: true, note: { required: true, label: 'Lý do từ chối *', placeholder: 'Giải thích để người bán có thể điều chỉnh tin đăng...' }, submit: ({ note }) => adminRequest(`/api/admin/products/${id}/review`, { method: 'PATCH', body: JSON.stringify({ action: 'reject', rejection_reason: note }) }) });
  }
  if (action === 'user-status' || action === 'user-role') {
    const user = find('users');
    if (!user || Number(user.id) === Number(adminState.user.id)) return;
    if (action === 'user-role') return openAdminAction({ title: 'Cập nhật vai trò', description: `${user.full_name || user.username} (@${user.username})`, label: 'Lưu vai trò', icon: 'bi-person-gear', role: user.role, submit: ({ role }) => adminRequest(`/api/admin/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) }) });
    const lock = user.status === 'active';
    return openAdminAction({ title: lock ? 'Khóa tài khoản' : 'Mở khóa tài khoản', description: `${user.full_name || user.username} (@${user.username})\n${lock ? 'Tài khoản sẽ tạm thời không thể đăng nhập và đăng tin.' : 'Người dùng sẽ có thể đăng nhập và sử dụng tài khoản trở lại.'}`, label: lock ? 'Khóa tài khoản' : 'Mở khóa tài khoản', danger: lock, icon: lock ? 'bi-lock' : 'bi-unlock', submit: () => adminRequest(`/api/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: lock ? 'locked' : 'active' }) }) });
  }
  if (action === 'edit-category') { const category = find('categories'); if (category) openCategoryModal(category); return; }
  if (action === 'delete-category') {
    const category = find('categories');
    return openAdminAction({ title: 'Xóa danh mục', description: `Bạn đang xóa danh mục “${category?.name || id}”. Danh mục cần trống tin đăng trước khi xóa.`, label: 'Xóa danh mục', icon: 'bi-trash3', danger: true, submit: () => adminRequest(`/api/admin/categories/${id}`, { method: 'DELETE' }) });
  }
  if (action === 'process-report') {
    const report = find('reports');
    if (!report) return;
    const readonly = !['pending', 'reviewed'].includes(report.status);
    const description = `Báo cáo #${id} · ${report.product?.title || 'Tin đăng đã gỡ'}\n${adminReasons[report.reason] || report.reason}${report.description ? `\n\n${report.description}` : ''}${readonly ? `\n\nGhi chú xử lý: ${report.admin_note || 'Không có ghi chú.'}` : `\n\nGỡ tin sẽ tính 1 vi phạm cho người bán. Đủ ${adminNumber.format(adminState.violationBanThreshold)} bài vi phạm bị gỡ/xóa, tài khoản sẽ tự động bị khóa. Mỗi sản phẩm chỉ tính một lần.`}`;
    return openAdminAction({ title: readonly ? 'Chi tiết báo cáo' : 'Xử lý báo cáo', description, label: 'Lưu xử lý', icon: 'bi-flag', readonly, decision: !readonly, hasProduct: Boolean(report.product), note: readonly ? null : { value: report.admin_note || '' }, submit: ({ note, decision }) => adminRequest(`/api/admin/reports/${id}/process`, { method: 'PATCH', body: JSON.stringify({ status: decision === 'resolved_hide' ? 'resolved' : decision, admin_note: note, hide_product: decision === 'resolved_hide' }) }) });
  }
  const comment = find('comments');
  if (!comment) return;
  if (action === 'detail-comment') return openCommentDetailModal(comment);
  if (action === 'approve-comment' || action === 'reject-comment') return quickAdminAction(target, `/api/admin/comments/${id}/review`, { action: action === 'approve-comment' ? 'approve' : 'reject' });
  if (action === 'delete-comment') openAdminAction({ title: 'Xóa bình luận', description: `${comment.user?.full_name || 'Người dùng'}: “${comment.content}”\nBình luận sẽ được xóa khỏi tin đăng.`, label: 'Xóa bình luận', icon: 'bi-chat-square-text', danger: true, submit: () => adminRequest(`/api/admin/comments/${id}`, { method: 'DELETE' }) });
}
