let membershipState = null;
let membershipPlans = [];
let membershipServices = [];
let membershipProducts = [];
let sandboxPayments = false;
let membershipBusy = false;
let membershipCheckout = null;
const membershipMoney = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const membershipStatus = { pending: ['Chờ thanh toán', 'warning'], paid: ['Đã thanh toán', 'success'], failed: ['Thất bại', 'danger'], cancelled: ['Đã hủy', 'secondary'] };

document.addEventListener('DOMContentLoaded', initMembershipPage);

function membershipEscape(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[char]); }
function membershipTokenHeaders(json = false) { return { Authorization: `Bearer ${localStorage.getItem('token') || ''}`, ...(json ? { 'Content-Type': 'application/json' } : {}) }; }
function membershipToast(message, tone = 'success') {
  if (window.PatuhiApp?.showToast) return PatuhiApp.showToast(message, tone);
  const container = document.getElementById('membership-toast-container');
  const toast = document.createElement('div'); toast.className = `toast align-items-center text-bg-${tone} border-0`; toast.role = 'status';
  toast.innerHTML = `<div class="d-flex"><div class="toast-body"></div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Đóng"></button></div>`;
  toast.querySelector('.toast-body').textContent = message; container.appendChild(toast); bootstrap.Toast.getOrCreateInstance(toast, { delay: 4500 }).show(); toast.addEventListener('hidden.bs.toast', () => toast.remove());
}

async function membershipRequest(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...membershipTokenHeaders(Boolean(options.body)), ...options.headers } });
  const json = await response.json();
  if (!response.ok || json.success === false) throw Object.assign(new Error(json.message || 'Không thể tải dữ liệu.'), { status: response.status, code: json.code });
  return json.data;
}

async function initMembershipPage() {
  const user = await PatuhiApp.checkAuth();
  if (!user) {
    document.getElementById('membership-alert').className = 'alert alert-info';
    document.getElementById('membership-alert').innerHTML = 'Đăng nhập để quản lý hội viên và thanh toán. <a href="/login?redirect=%2Fmembership" class="alert-link">Đăng nhập</a>.';
  }
  document.getElementById('service-packages').addEventListener('click', handleServicePurchase);
  document.getElementById('membership-plans').addEventListener('click', handleMembershipPurchase);
  document.getElementById('refresh-payment-history').addEventListener('click', loadPaymentHistory);
  document.getElementById('restore-listings').addEventListener('click', restoreQuotaListings);
  try {
    const [plans, services] = await Promise.all([membershipRequest('/api/membership/plans'), membershipRequest('/api/services')]);
    membershipPlans = plans.plans || [];
    membershipServices = services.services || [];
    sandboxPayments = services.sandbox_enabled === true;
    renderMembershipPlans(); renderMembershipServices();
    if (user) await Promise.all([loadMembershipState(), loadMembershipProducts(), loadPaymentHistory(), loadQuotaUsage()]);
  } catch (error) {
    document.getElementById('membership-alert').className = 'alert alert-danger';
    document.getElementById('membership-alert').textContent = error.message;
  }
}

function renderMembershipPlans() {
  const target = document.getElementById('membership-plans');
  if (!membershipPlans.length) { target.innerHTML = '<div class="col-12 text-muted">Chưa có gói hội viên đang mở bán.</div>'; return; }
  target.innerHTML = membershipPlans.map(plan => {
    const code = membershipEscape(plan.code); const price = Number(plan.price);
    const active = membershipState?.plan?.code === plan.code;
    const fields = [
      [`${Number(plan.listing_quota)} lượt đăng mỗi ${Number(plan.cycle_days)} ngày`, true],
      [`Tối đa ${Number(plan.active_listing_limit)} tin hoạt động`, true],
      [`${Number(plan.boost_quota)} lượt đẩy tin`, Number(plan.boost_quota) > 0],
      [`${Number(plan.vip_quota)} lượt nâng cấp VIP · ${Number(plan.vip_days)} ngày/lượt`, Number(plan.vip_quota) > 0],
      [`Huy hiệu ${membershipEscape(plan.seller_badge)}`, true],
      ['Thống kê nâng cao', Boolean(plan.advanced_stats)], ['Gian hàng riêng', Boolean(plan.private_store)]
    ];
    return `<div class="col"><article class="plan-card ${code === 'pro' ? 'pro' : code === 'vip' ? 'vip' : ''} card rounded-4 shadow-sm h-100"><div class="card-body p-4 d-flex flex-column">
      <div class="d-flex justify-content-between align-items-center"><h3 class="h4 fw-bold mb-0">${membershipEscape(plan.name)}</h3>${active ? '<span class="badge text-bg-success">Đang dùng</span>' : ''}</div>
      <div class="display-6 fw-bold mt-3">${membershipMoney.format(price)}<span class="fs-6 fw-normal text-muted"> / ${Number(plan.cycle_days)} ngày</span></div>
      <ul class="list-unstyled d-grid gap-2 my-4">${fields.map(([label, yes]) => `<li class="small ${yes ? '' : 'text-muted'}"><i class="bi ${yes ? 'bi-check-circle-fill text-success' : 'bi-dash-circle text-secondary'} me-2" aria-hidden="true"></i>${label}</li>`).join('')}</ul>
      ${code === 'free' ? '<a class="btn btn-outline-secondary rounded-pill mt-auto" href="/post">Đăng tin miễn phí</a>' : `<button class="btn btn-warning text-dark fw-semibold rounded-pill mt-auto" type="button" data-plan-code="${code}" ${active ? 'disabled' : ''}>${active ? 'Đang sử dụng' : `Nâng cấp ${membershipEscape(plan.name)}`}</button>`}
    </div></article></div>`;
  }).join('');
}

function quotaProgress(label, item) {
  const total = Number(item.limit) + Number(item.extra || 0); const used = Number(item.used); const percent = total > 0 ? Math.min(100, used / total * 100) : 0;
  return `<div class="quota-row"><div class="d-flex justify-content-between gap-3 mb-2"><span class="small fw-semibold">${label}</span><span class="small text-muted">${used} / ${total} · còn ${Math.max(0, total - used)}</span></div><div class="quota-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${used}"><div class="quota-fill" style="width:${percent}%"></div></div></div>`;
}

function renderMembershipState() {
  const target = document.getElementById('current-membership');
  if (!membershipState) { target.innerHTML = '<div class="text-muted">Đăng nhập để xem quyền lợi hiện tại.</div>'; return; }
  const { plan, subscription, period, quotas } = membershipState;
  target.innerHTML = `<div class="d-flex flex-wrap align-items-start justify-content-between gap-3"><div><span class="small text-uppercase fw-bold text-warning">Gói hiện tại</span><h2 class="h3 fw-bold mt-1 mb-1">${membershipEscape(plan.name)} <span class="badge text-bg-light border">${membershipEscape(plan.seller_badge)}</span></h2><div class="small text-muted">${subscription ? `Hết hạn ${new Date(subscription.ends_at).toLocaleDateString('vi-VN')}` : `Chu kỳ FREE đến ${new Date(`${period.ends_at}T00:00:00`).toLocaleDateString('vi-VN')}`}</div></div><span class="badge rounded-pill ${subscription ? 'text-bg-success' : 'text-bg-secondary'}">${subscription ? 'Đang hoạt động' : 'Miễn phí'}</span></div>
    <div class="row g-4 mt-1"><div class="col-md-6">${quotaProgress('Lượt đăng tin trong chu kỳ', quotas.listings)}${quotaProgress('Tin đang hoạt động', quotas.active_listings)}</div><div class="col-md-6">${quotaProgress('Lượt đẩy tin', quotas.boosts)}${quotaProgress('Lượt nâng cấp VIP', quotas.vip)}</div></div>
    ${quotas.listings.remaining === 0 ? '<div class="alert alert-warning small mt-4 mb-0"><i class="bi bi-exclamation-circle me-1"></i>Đã hết lượt đăng trong chu kỳ. Nâng cấp gói hoặc mua thêm lượt đăng để tiếp tục.</div>' : ''}`;
  renderMembershipPlans();
}

async function loadMembershipState() {
  const data = await membershipRequest('/api/membership/me');
  membershipState = data.membership; sandboxPayments = data.sandbox_enabled === true || sandboxPayments;
  renderMembershipState(); renderHiddenListings(data.temporarily_hidden_listings || []);
}

function renderHiddenListings(products) {
  const section = document.getElementById('restore-listings-section');
  section.classList.toggle('d-none', products.length === 0);
  document.getElementById('restore-listings-list').innerHTML = products.map(product => `<label class="form-check border rounded-3 p-3 ps-5"><input class="form-check-input" type="checkbox" value="${Number(product.id)}"><span class="fw-semibold">${membershipEscape(product.title)}</span><span class="small text-muted ms-2">Tin đang được tạm ẩn do hạn mức</span></label>`).join('');
}

async function renderMembershipServices() {
  const target = document.getElementById('service-packages');
  target.innerHTML = membershipServices.map(service => `<div class="col"><article class="service-choice p-3 h-100 d-flex flex-column"><div class="d-flex justify-content-between gap-2"><h3 class="h6 fw-bold">${membershipEscape(service.name)}</h3><span class="fw-bold text-danger text-nowrap">${membershipMoney.format(Number(service.price))}</span></div><p class="small text-muted mb-3">${service.service_type === 'extra_listing' ? 'Thêm lượt đăng trong chu kỳ; không tăng hạn mức tin hoạt động.' : service.service_type === 'boost' ? 'Làm mới thứ tự tin đăng; giới hạn 12 giờ giữa mỗi lần đẩy.' : `Hiển thị VIP trong ${Number(service.duration_days)} ngày; thời hạn được cộng nối.`}</p><button type="button" class="btn btn-outline-warning text-dark rounded-pill mt-auto" data-service-code="${membershipEscape(service.code)}">Tạo đơn thanh toán</button></article></div>`).join('') || '<div class="col-12 text-muted">Chưa có dịch vụ đang mở bán.</div>';
}

async function loadMembershipProducts() {
  const select = document.getElementById('service-product');
  try {
    const data = await membershipRequest('/api/users/my-listings?limit=100');
    membershipProducts = (data.products || []).filter(product => product.status === 'approved' && !product.is_out_of_stock && !product.quota_hidden);
    select.innerHTML = '<option value="">-- Chọn khi mua VIP hoặc đẩy tin --</option>' + membershipProducts.map(product => `<option value="${Number(product.id)}">${membershipEscape(product.title)}</option>`).join('');
  } catch (error) { select.innerHTML = `<option value="">${membershipEscape(error.message)}</option>`; }
}

async function createMembershipOrder(itemType, itemCode, productId = null) {
  if (membershipBusy) return;
  membershipBusy = true;
  try {
    const quantity = itemType === 'service' ? Number(document.getElementById('service-quantity').value) : 1;
    const data = await membershipRequest('/api/payments/create', { method: 'POST', body: JSON.stringify({ item_type: itemType, item_code: itemCode, ...(productId ? { product_id: productId } : {}), quantity }) });
    sandboxPayments = data.sandbox_enabled === true || sandboxPayments;
    membershipCheckout = data.order;
    renderMembershipPayment();
    membershipToast(data.order.reference + ' · Đơn chờ xác nhận thanh toán.', 'success');
    document.getElementById('membership-payment-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await loadPaymentHistory();
  } catch (error) { membershipToast(error.message, 'danger'); }
  finally { membershipBusy = false; }
}

function renderMembershipPayment() {
  const section = document.getElementById('membership-payment-section');
  const content = document.getElementById('membership-payment-content');
  const order = membershipCheckout;
  if (!section || !content || !order) return;
  section.classList.remove('d-none');
  const item = membershipPlans.find(plan => plan.code === order.item_code) || membershipServices.find(service => service.code === order.item_code);
  const name = membershipEscape(item?.name || order.item_code);
  const amount = membershipMoney.format(Number(order.amount));
  if (order.status === 'paid') {
    content.innerHTML = `<div class="text-center"><i class="bi bi-check-circle-fill text-success display-4"></i><h2 class="h3 fw-bold mt-3" id="membership-payment-heading">Thanh toán thành công</h2><p class="text-muted">Gói <strong>${name}</strong> đã được kích hoạt.</p></div>`;
    return;
  }
  content.innerHTML = `<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4"><div><span class="small text-uppercase fw-bold text-warning">Thanh toán gói hội viên</span><h2 class="h3 fw-bold mt-1 mb-0" id="membership-payment-heading" tabindex="-1">Hoàn tất thanh toán</h2></div><span class="badge text-bg-warning">Chờ thanh toán</span></div>
    <div class="alert alert-info small"><i class="bi bi-info-circle me-1"></i>Đây là giao dịch demo. Không cần chuyển tiền thật; hãy bấm xác nhận sau khi kiểm tra thông tin.</div>
    <div class="row g-4"><div class="col-md-5"><div class="bg-light rounded-4 p-4"><div class="small text-muted">Gói đã chọn</div><div class="h5 fw-bold mt-1">${name}</div><div class="small text-muted mt-3">Mã giao dịch</div><div class="font-monospace">${membershipEscape(order.reference)}</div><div class="small text-muted mt-3">Tổng thanh toán</div><div class="display-6 fw-bold text-danger">${amount}</div></div></div>
    <div class="col-md-7"><div class="border rounded-4 p-4"><h3 class="h5 fw-bold"><i class="bi bi-bank me-2"></i>Thông tin chuyển khoản</h3><dl class="small mt-3"><div class="d-flex justify-content-between gap-3"><dt>Ngân hàng</dt><dd class="fw-semibold">Ngân hàng mô phỏng Patuhi</dd></div><div class="d-flex justify-content-between gap-3"><dt>Tài khoản</dt><dd class="fw-semibold">PATUHI DEMO</dd></div><div class="d-flex justify-content-between gap-3"><dt>Nội dung</dt><dd class="font-monospace fw-semibold">${membershipEscape(order.reference)}</dd></div></dl><button type="button" class="btn btn-warning text-dark fw-bold rounded-pill w-100 mt-3" data-membership-confirm="${Number(order.id)}"><i class="bi bi-check-circle me-2"></i>Tôi đã chuyển khoản</button></div></div></div>`;
  content.querySelector('[data-membership-confirm]').addEventListener('click', event => confirmMembershipPayment(event.currentTarget));
}

async function confirmMembershipPayment(button) {
  button.disabled = true;
  try {
    const data = await membershipRequest(`/api/payments/${button.dataset.membershipConfirm}/sandbox-confirm`, { method: 'POST' });
    membershipCheckout = data.order;
    renderMembershipPayment();
    await Promise.all([loadMembershipState(), loadPaymentHistory(), loadQuotaUsage()]);
    membershipToast('Thanh toán thành công, gói đã được kích hoạt.', 'success');
  } catch (error) { membershipToast(error.message, 'danger'); button.disabled = false; }
}

function handleMembershipPurchase(event) {
  const button = event.target.closest('[data-plan-code]'); if (!button) return;
  if (!membershipState) { location.href = '/login?redirect=%2Fmembership'; return; }
  createMembershipOrder('membership', button.dataset.planCode);
}

function handleServicePurchase(event) {
  const button = event.target.closest('[data-service-code]'); if (!button) return;
  if (!membershipState) { location.href = '/login?redirect=%2Fmembership'; return; }
  const service = membershipServices.find(item => item.code === button.dataset.serviceCode);
  const productId = ['boost', 'vip'].includes(service?.service_type) ? Number(document.getElementById('service-product').value) : null;
  if (['boost', 'vip'].includes(service?.service_type) && !productId) return membershipToast('Chọn tin đã duyệt và đang hoạt động trước.', 'warning');
  createMembershipOrder('service', button.dataset.serviceCode, productId);
}

async function loadPaymentHistory() {
  const target = document.getElementById('payment-history');
  try {
    const data = await membershipRequest('/api/payments/history');
     if (!membershipCheckout) {
       const pending = data.orders.find(order => order.status === 'pending');
       if (pending) { membershipCheckout = pending; renderMembershipPayment(); }
     }
     target.innerHTML = data.orders.length ? data.orders.map(order => {
      const [label, tone] = membershipStatus[order.status] || ['Không rõ', 'secondary'];
      const item = membershipPlans.find(plan => plan.code === order.item_code) || membershipServices.find(service => service.code === order.item_code);
      return `<div class="border-bottom py-3 d-flex flex-wrap justify-content-between align-items-center gap-2"><div><div class="fw-semibold">${membershipEscape(item?.name || order.metadata?.name || order.item_code)}</div><div class="small text-muted">Mã <span class="payment-reference">${membershipEscape(order.reference)}</span> · ${new Date(order.created_at || order.createdAt).toLocaleString('vi-VN')}</div></div><div class="text-end"><span class="badge text-bg-${tone}">${label}</span><div class="fw-bold mt-1">${membershipMoney.format(Number(order.amount))}</div>${order.status === 'pending' && sandboxPayments ? `<button class="btn btn-sm btn-outline-primary rounded-pill mt-2" data-sandbox-confirm="${Number(order.id)}">Xác nhận sandbox</button>` : ''}</div></div>`;
    }).join('') : '<div class="text-muted small py-3">Chưa có giao dịch thanh toán.</div>';
    target.querySelectorAll('[data-sandbox-confirm]').forEach(button => button.addEventListener('click', () => confirmSandbox(button)));
  } catch (error) { target.innerHTML = `<div class="alert alert-info small">${membershipEscape(error.message)}</div>`; }
}

async function confirmSandbox(button) {
  button.disabled = true;
  try { const data = await membershipRequest(`/api/payments/${button.dataset.sandboxConfirm}/sandbox-confirm`, { method: 'POST' }); membershipToast(data.order.status === 'paid' ? 'Sandbox đã xác nhận thanh toán.' : 'Đơn đã được cập nhật.'); await Promise.all([loadMembershipState(), loadPaymentHistory(), loadQuotaUsage()]); }
  catch (error) { membershipToast(error.message, 'danger'); button.disabled = false; }
}

async function restoreQuotaListings() {
  const ids = [...document.querySelectorAll('#restore-listings-list input:checked')].map(input => Number(input.value));
  if (!ids.length) return membershipToast('Chọn ít nhất một tin muốn hoạt động.', 'warning');
  try { await membershipRequest('/api/membership/listings/restore', { method: 'POST', body: JSON.stringify({ product_ids: ids }) }); membershipToast('Đã khôi phục các tin đã chọn.'); await loadMembershipState(); }
  catch (error) { membershipToast(error.message, 'danger'); await loadMembershipState(); }
}

async function loadQuotaUsage() {
  const target = document.getElementById('quota-usage-history');
  try {
    const data = await membershipRequest('/api/membership/usage');
    target.innerHTML = data.usage.length ? `<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Thời gian</th><th>Quyền lợi</th><th>Tin đăng</th><th class="text-end">Số lượt</th></tr></thead><tbody>${data.usage.map(row => `<tr><td class="small text-muted">${new Date(row.created_at || row.createdAt).toLocaleString('vi-VN')}</td><td>${membershipEscape(row.action.replaceAll('_', ' '))}</td><td>${membershipEscape(row.product?.title || '—')}</td><td class="text-end">${Number(row.quantity)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="text-muted small">Chưa có lịch sử sử dụng quyền lợi.</div>';
  } catch (error) { target.innerHTML = `<div class="text-muted small">${membershipEscape(error.message)}</div>`; }
}
