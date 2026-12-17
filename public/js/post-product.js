let editProductId = null;
const isAdminEditPopup = window.parent !== window && new URLSearchParams(window.location.search).get('admin_popup') === '1';
function notifyAdminEditor(type, values = {}) {
  if (isAdminEditPopup) window.parent.postMessage({ type, ...values }, window.location.origin);
}
let selectedFiles = [];
let removedImageIds = [];
let currentPostStep = 1;
let postImageSelectionError = '';
let postDraftKey = null;
let postDraftImageKey = null;
let postDraftReady = false;
let postDraftDatabasePromise = null;
let postDraftImageWarningShown = false;
const postOptionalGroups = {
  defects: ['defect_details'], accessories: ['accessories'],
  delivery: ['delivery_method', 'delivery_details'], returns: ['return_policy']
};
const postDraftFieldIds = [
  'post-category', 'post-category-other', 'post-title', 'post-brand', 'post-brand-other',
  'post-model', 'post-model-other', 'post-condition', 'post-condition-other',
  'post-price', 'post-phone', 'post-location', 'post-description',
  'post-has-warranty', 'post-warranty-duration', 'post-warranty-policy',
  'post-defect-details', 'post-accessories', 'post-delivery-method',
  'post-delivery-details', 'post-return-policy', 'post-is-negotiable',
  ...Object.keys(postOptionalGroups).map(group => `post-enable-${group}`)
];
const phoneModelsByBrand = {
  Apple: [
    'iPhone 4', 'iPhone 4 CDMA', 'iPhone 4s', 'iPhone 5', 'iPhone 5c', 'iPhone 5s',
    'iPhone 6', 'iPhone 6 Plus', 'iPhone 6s', 'iPhone 6s Plus', 'iPhone SE (thế hệ 1)',
    'iPhone 7', 'iPhone 7 Plus', 'iPhone 8', 'iPhone 8 Plus', 'iPhone X',
    'iPhone XS', 'iPhone XS Max', 'iPhone XR', 'iPhone 11', 'iPhone 11 Pro',
    'iPhone 11 Pro Max', 'iPhone SE (thế hệ 2)', 'iPhone 12 mini', 'iPhone 12',
    'iPhone 12 Pro', 'iPhone 12 Pro Max', 'iPhone 13 mini', 'iPhone 13',
    'iPhone 13 Pro', 'iPhone 13 Pro Max', 'iPhone SE (thế hệ 3)', 'iPhone 14',
    'iPhone 14 Plus', 'iPhone 14 Pro', 'iPhone 14 Pro Max', 'iPhone 15',
    'iPhone 15 Plus', 'iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 16e',
    'iPhone 16', 'iPhone 16 Plus', 'iPhone 16 Pro', 'iPhone 16 Pro Max',
    'iPhone 17', 'iPhone 17 Air', 'iPhone 17 Pro', 'iPhone 17 Pro Max', 'iPhone 17e'
  ],
  Samsung: [
    'Galaxy S25', 'Galaxy S25+', 'Galaxy S25 Ultra', 'Galaxy S24', 'Galaxy S24+',
    'Galaxy S24 Ultra', 'Galaxy S23', 'Galaxy S23+', 'Galaxy S23 Ultra', 'Galaxy S22',
    'Galaxy S22+', 'Galaxy S22 Ultra', 'Galaxy S21', 'Galaxy S21+', 'Galaxy S21 Ultra',
    'Galaxy S20', 'Galaxy S20+', 'Galaxy S20 Ultra', 'Galaxy Note 20', 'Galaxy Note 20 Ultra',
    'Galaxy Note 10', 'Galaxy Note 10+', 'Galaxy Z Fold 6', 'Galaxy Z Fold 5',
    'Galaxy Z Fold 4', 'Galaxy Z Fold 3', 'Galaxy Z Flip 6', 'Galaxy Z Flip 5',
    'Galaxy Z Flip 4', 'Galaxy Z Flip 3', 'Galaxy A56', 'Galaxy A55', 'Galaxy A54',
    'Galaxy A53', 'Galaxy A35', 'Galaxy A34', 'Galaxy A25', 'Galaxy A15', 'Galaxy A14'
  ],
  Xiaomi: [
    'Xiaomi 15', 'Xiaomi 15 Pro', 'Xiaomi 15 Ultra', 'Xiaomi 14', 'Xiaomi 14 Pro',
    'Xiaomi 14 Ultra', 'Xiaomi 13', 'Xiaomi 13 Pro', 'Xiaomi 13 Ultra', 'Xiaomi 12',
    'Xiaomi 12 Pro', 'Xiaomi 12T', 'Xiaomi 12T Pro', 'Redmi Note 14', 'Redmi Note 14 Pro',
    'Redmi Note 14 Pro+', 'Redmi Note 13', 'Redmi Note 13 Pro', 'Redmi Note 13 Pro+',
    'Redmi Note 12', 'Redmi Note 12 Pro+', 'Redmi 13C', 'Redmi 12', 'POCO F6',
    'POCO F6 Pro', 'POCO X6', 'POCO X6 Pro', 'POCO X5 Pro'
  ],
  OPPO: [
    'Find X8', 'Find X8 Pro', 'Find X7', 'Find X7 Ultra', 'Find X6 Pro', 'Find N5',
    'Find N3', 'Find N2', 'Reno 13', 'Reno 13 Pro', 'Reno 12', 'Reno 12 Pro',
    'Reno 11', 'Reno 11 Pro', 'Reno 10', 'Reno 10 Pro+', 'A5 Pro', 'A3 Pro',
    'A78', 'A58', 'A38', 'A18'
  ],
  Vivo: [
    'X200', 'X200 Pro', 'X100', 'X100 Pro', 'X90', 'X90 Pro', 'X80', 'X80 Pro',
    'V40', 'V40 Pro', 'V30', 'V30 Pro', 'V29', 'V29e', 'V27', 'V27e', 'V25',
    'Y200', 'Y100', 'Y78', 'Y36', 'Y35', 'Y22s'
  ],
  Huawei: [
    'Pura 70', 'Pura 70 Pro', 'Pura 70 Ultra', 'P60', 'P60 Pro', 'P50', 'P50 Pro',
    'Mate 70', 'Mate 70 Pro', 'Mate 60', 'Mate 60 Pro', 'Mate 50', 'Mate 50 Pro',
    'Mate X5', 'Mate X3', 'Nova 13', 'Nova 12', 'Nova 11', 'Nova 10'
  ],
  Sony: [
    'Xperia 1 VII', 'Xperia 1 VI', 'Xperia 1 V', 'Xperia 1 IV', 'Xperia 5 V',
    'Xperia 5 IV', 'Xperia 10 VI', 'Xperia 10 V', 'Xperia 10 IV', 'Xperia Pro-I'
  ]
};
const phoneBrandOptions = Object.keys(phoneModelsByBrand);
const postFieldValidationMessages = {
  'post-defect-details': 'Lỗi và lịch sử sửa chữa tối đa 1.000 ký tự.',
  'post-accessories': 'Phụ kiện đi kèm tối đa 500 ký tự.',
  'post-delivery-details': 'Chi tiết giao nhận tối đa 500 ký tự.',
  'post-return-policy': 'Chính sách kiểm tra và đổi trả tối đa 1.000 ký tự.',
  'post-warranty-duration': 'Vui lòng nhập thời hạn bảo hành, tối đa 100 ký tự.',
  'post-warranty-policy': 'Vui lòng nhập đơn vị và điều kiện bảo hành, tối đa 1.000 ký tự.',
  'post-category': 'Vui lòng chọn danh mục sản phẩm.',
  'post-category-other': 'Tên danh mục khác phải từ 1 đến 100 ký tự.',
  'post-title': 'Tiêu đề tin đăng từ 5 đến 200 ký tự.',
  'post-brand-other': 'Vui lòng nhập hãng (tối đa 100 ký tự).',
  'post-model-other': 'Vui lòng nhập model (tối đa 100 ký tự).',
  'post-condition': 'Vui lòng chọn tình trạng sản phẩm.',
  'post-condition-other': 'Vui lòng nhập tình trạng sản phẩm (tối đa 100 ký tự).',
  'post-price': 'Giá bán phải là số hợp lệ và không được âm.',
  'post-description': 'Mô tả sản phẩm phải có ít nhất 10 ký tự.',
  'post-location': 'Địa chỉ/Khu vực không được để trống.'
};

document.addEventListener('DOMContentLoaded', async () => {
  for (const group of Object.keys(postOptionalGroups)) {
    document.getElementById(`post-enable-${group}`).addEventListener('change', togglePostOptionalFields);
  }
  togglePostOptionalFields();
  document.getElementById('post-has-warranty').addEventListener('change', togglePostWarranty);
  togglePostWarranty();
  const form = document.getElementById('post-product-form');
  // Kiểm tra đăng nhập
  const user = await PatuhiApp.checkAuth();
  if (!user) {
    PatuhiApp.showToast('Vui lòng đăng nhập để đăng tin bán sản phẩm!', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }, 1000);
    return;
  }

  // Tải danh mục
  await loadCategories();
  document.getElementById('post-category').addEventListener('change', () => {
    updateOtherCategoryField();
    updateBrandModelOptions();
  });
  document.getElementById('post-brand').addEventListener('change', () => {
    document.getElementById('post-brand-search').value = '';
    filterPostSelectOptions('post-brand-search', 'post-brand', 'post-brand-search-empty');
    toggleOtherProductField('brand');
    updateModelOptions();
  });
  document.getElementById('post-model').addEventListener('change', () => toggleOtherProductField('model'));
  document.getElementById('post-brand-search').addEventListener('input', () => {
    filterPostSelectOptions('post-brand-search', 'post-brand', 'post-brand-search-empty');
  });
  document.getElementById('post-model-search').addEventListener('input', () => {
    filterPostSelectOptions('post-model-search', 'post-model', 'post-model-search-empty');
  });
  setupPostSearchableSelect('brand');
  setupPostSearchableSelect('model');
  document.getElementById('post-condition').addEventListener('change', toggleOtherConditionField);
  setupLocationSuggestions();
  updateBrandModelOptions();

  // Kiểm tra xem có đang ở chế độ sửa tin không
  const urlParams = new URLSearchParams(window.location.search);
  const editId = urlParams.get('edit');
  if (editId && user.role !== 'admin') {
    const notice = document.getElementById('post-review-notice');
    notice.textContent = 'Sau khi gửi cập nhật, tin đăng sẽ chuyển sang Chờ duyệt và tạm ngừng hiển thị công khai. Nội dung mới chỉ được công khai sau khi Quản trị viên duyệt.';
    notice.hidden = false;
  }
  postDraftKey = `patuhi:post-draft:${user.id}:${editId || 'new'}`;
  postDraftImageKey = `${postDraftKey}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  if (editId) {
    editProductId = editId;
    await loadProductForEdit(editId);
  } else {
    // Tự điền số điện thoại nếu user có sẵn
    if (user.phone) {
      document.getElementById('post-phone').value = user.phone;
    }
  }
  const draft = await restorePostDraft();
  postDraftReady = true;
  form.addEventListener('input', handlePostFieldChange);
  form.addEventListener('change', handlePostFieldChange);
  window.addEventListener('pagehide', savePostDraft);
  document.getElementById('btn-cancel-post').addEventListener('click', async (event) => {
    event.preventDefault();
    await clearPostDraft();
    if (isAdminEditPopup) {
      notifyAdminEditor('admin-product-edit-cancel');
      return;
    }
    window.location.href = '/';
  });
  updatePostStepIndicators();
  if (draft) {
    requestAnimationFrame(() => window.scrollTo({ top: Number(draft.scrollY) || 0, behavior: 'instant' }));
  }
});

async function setupLocationSuggestions() {
  const input = document.getElementById('post-location');
  const list = document.getElementById('post-location-suggestions');
  const status = document.getElementById('post-location-status');
  if (!input || !list || !status) return;

  let timer;
  let controller;
  let skipNextSearch = false;
  const hide = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  };
  const search = async () => {
    const query = input.value.trim();
    if (query.length < 3) {
      hide();
      status.textContent = 'Nhập ít nhất 3 ký tự để xem gợi ý từ bản đồ.';
      return;
    }
    controller?.abort();
    controller = new AbortController();
    status.textContent = 'Đang tìm địa điểm...';
    try {
      const params = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', limit: '6', countrycodes: 'vn' });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Location search failed');
      const places = await response.json();
      list.replaceChildren();
      places.forEach(place => {
        const option = document.createElement('button');
        option.type = 'button';
        option.setAttribute('role', 'option');
        option.textContent = place.display_name;
        option.addEventListener('click', () => {
          input.value = place.display_name;
          skipNextSearch = true;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          status.textContent = 'Đã chọn địa điểm từ bản đồ.';
          hide();
        });
        list.appendChild(option);
      });
      list.hidden = !places.length;
      input.setAttribute('aria-expanded', String(Boolean(places.length)));
       status.textContent = places.length ? 'Chọn đúng địa điểm trong danh sách gợi ý.' : 'Không tìm thấy. Bạn có thể nhập khu vực thủ công.';
    } catch (error) {
      if (error.name === 'AbortError') return;
      hide();
      status.textContent = 'Không tải được gợi ý bản đồ. Bạn vẫn có thể nhập địa điểm thủ công.';
    }
  };

  input.addEventListener('input', () => {
    // Xóa lỗi required ngay khi người dùng bắt đầu nhập địa chỉ.
    // Nếu không, customValidity cũ có thể làm trình duyệt hiện dấu chấm than dù ô đã có dữ liệu.
    setPostFieldError(input, '');
    clearTimeout(timer);
    if (skipNextSearch) {
      skipNextSearch = false;
      return;
    }
    timer = setTimeout(search, 400);
  });
  input.addEventListener('focus', () => { if (list.childElementCount) list.hidden = false; });
  document.addEventListener('click', event => {
    if (!input.parentElement.contains(event.target)) hide();
  });
}

function loadGooglePlaces(apiKey) {
  if (window.google?.maps?.places) return Promise.resolve();
  if (window.patuhiGooglePlacesPromise) return window.patuhiGooglePlacesPromise;
  window.patuhiGooglePlacesPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&language=vi&region=VN`;
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return window.patuhiGooglePlacesPromise;
}

// Nội dung lưu theo tab; IndexedDB giữ nguyên file ảnh mà không bị giới hạn dung lượng sessionStorage.
function savePostDraft() {
  if (!postDraftReady) return;
  try {
    sessionStorage.setItem(postDraftKey, JSON.stringify({
      step: currentPostStep,
      fields: Object.fromEntries(postDraftFieldIds.map(id => {
        const field = document.getElementById(id);
        return [id, field.type === 'checkbox' ? field.checked : field.value];
      })),
      removedImageIds,
      imageKey: postDraftImageKey,
      scrollY: window.scrollY
    }));
  } catch (error) {
    console.warn('Không thể lưu tạm tin đăng:', error);
  }
}

async function accessPostDraftImages(mode, action) {
  if (!postDraftDatabasePromise) {
    postDraftDatabasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open('patuhi-post-drafts', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  const database = await postDraftDatabasePromise;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('images', mode);
    const request = action(transaction.objectStore('images'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error || request.error);
  });
}

async function savePostDraftImages() {
  if (!postDraftReady) return;
  const files = [...selectedFiles];
  savePostDraft();
  try {
    await accessPostDraftImages('readwrite', (store) => files.length
      ? store.put(files, postDraftImageKey)
      : store.delete(postDraftImageKey));
  } catch (error) {
    console.warn('Không thể lưu tạm ảnh tin đăng:', error);
    if (!postDraftImageWarningShown) {
      PatuhiApp.showToast('Không thể lưu tạm ảnh. Bạn có thể cần chọn lại ảnh sau khi tải lại trang.', 'warning');
      postDraftImageWarningShown = true;
    }
  }
}

async function restorePostDraft() {
  let draft;
  try {
    draft = JSON.parse(sessionStorage.getItem(postDraftKey));
  } catch (error) {
    console.warn('Không thể đọc tin đăng đang nhập:', error);
  }
  if (!draft || !draft.fields) return null;

  document.getElementById('post-category').value = draft.fields['post-category'] || '';
  updateOtherCategoryField();
  updateBrandModelOptions();
  const productFieldIds = ['post-brand', 'post-brand-other', 'post-model', 'post-model-other'];
  postDraftFieldIds.forEach((id) => {
    if (productFieldIds.includes(id)) return;
    if (document.getElementById(id).type === 'checkbox') {
      if (typeof draft.fields[id] === 'boolean') document.getElementById(id).checked = draft.fields[id];
      return;
    }
    if (typeof draft.fields[id] === 'string') document.getElementById(id).value = draft.fields[id];
  });
  for (const field of ['brand', 'model']) {
    if (field === 'model') updateModelOptions();
    const value = draft.fields[`post-${field}`];
    if (typeof value === 'string') setProductFieldValue(field, value);
    const otherValue = draft.fields[`post-${field}-other`];
    if (value === 'Khác' && typeof otherValue === 'string') {
      document.getElementById(`post-${field}-other`).value = otherValue;
    }
  }
  toggleOtherConditionField();
  togglePostWarranty();
  removedImageIds = Array.isArray(draft.removedImageIds) ? draft.removedImageIds : [];
  for (const [group, fields] of Object.entries(postOptionalGroups)) {
    if (typeof draft.fields[`post-enable-${group}`] !== 'boolean') {
      document.getElementById(`post-enable-${group}`).checked = fields.some(field => document.getElementById(`post-${field.replaceAll('_', '-')}`).value.trim());
    }
  }
  togglePostOptionalFields();
  removedImageIds.forEach((id) => document.getElementById(`exist-img-${id}`)?.remove());

  if (typeof draft.imageKey === 'string') {
    postDraftImageKey = draft.imageKey;
    try {
      const files = await accessPostDraftImages('readonly', (store) => store.get(postDraftImageKey));
      selectedFiles = Array.isArray(files) ? files.filter((file) => file instanceof File) : [];
    } catch (error) {
      console.warn('Không thể khôi phục ảnh tin đăng:', error);
    }
  }
  renderSelectedImages();
  showPostStep([1, 2, 3, 4].includes(draft.step) ? draft.step : 1);
  return draft;
}

async function clearPostDraft() {
  postDraftReady = false;
  try {
    sessionStorage.removeItem(postDraftKey);
  } catch (error) {
    console.warn('Không thể xóa tin đăng lưu tạm:', error);
  }
  try {
    await accessPostDraftImages('readwrite', (store) => store.delete(postDraftImageKey));
  } catch (error) {
    console.warn('Không thể xóa ảnh tin đăng lưu tạm:', error);
  }
}

function updateOtherCategoryField() {
  const isOther = document.getElementById('post-category').value === 'other';
  const group = document.getElementById('other-category-group');
  const input = document.getElementById('post-category-other');
  group.hidden = !isOther;
  input.required = isOther;
  if (!isOther) {
    input.value = '';
    setPostFieldError(input, '');
  }
}

function updateBrandModelOptions() {
  document.getElementById('post-brand-search').value = '';
  const category = document.getElementById('post-category');
  const isPhone = category.selectedOptions[0]?.textContent.toLowerCase().includes('điện thoại');
  const brand = getProductFieldValue('brand');
  const model = getProductFieldValue('model');
  const select = document.getElementById('post-brand');
  const values = isPhone ? phoneBrandOptions : [];
  select.innerHTML = '<option value="">-- Chọn hãng --</option>' +
    values.map((value) => `<option value="${value}">${value}</option>`).join('') +
    '<option value="Khác">Khác</option>';

  if (brand) {
    setProductFieldValue('brand', brand);
  } else {
    select.value = isPhone ? '' : 'Khác';
    toggleOtherProductField('brand');
  }
  filterPostSelectOptions('post-brand-search', 'post-brand', 'post-brand-search-empty');
  updateModelOptions(model);
}

function updateModelOptions(model = '') {
  const search = document.getElementById('post-model-search');
  search.value = '';
  const category = document.getElementById('post-category');
  const isPhone = category.selectedOptions[0]?.textContent.toLowerCase().includes('điện thoại');
  const brand = document.getElementById('post-brand').value;
  const values = isPhone ? phoneModelsByBrand[brand] || [] : [];
  const select = document.getElementById('post-model');
  const input = document.getElementById('post-model-other');
  select.innerHTML = '<option value="">-- Chọn model --</option>' +
    values.map((value) => `<option value="${value}">${value}</option>`).join('') +
    '<option value="Khác">Tự nhập</option>';
  select.value = !isPhone || brand === 'Khác' ? 'Khác' : '';
  input.value = '';
  setPostFieldError(select, '');
  setPostFieldError(input, '');
  toggleOtherProductField('model');
  if (model) setProductFieldValue('model', model);
  filterPostSelectOptions('post-model-search', 'post-model', 'post-model-search-empty');
}

function normalizePostSearchText(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi');
}

function filterPostSelectOptions(searchId, selectId, emptyId) {
  const query = normalizePostSearchText(document.getElementById(searchId).value.trim());
  const select = document.getElementById(selectId);
  const field = selectId === 'post-brand' ? 'brand' : 'model';
  const list = document.getElementById(`post-${field}-options`);
  const options = [...select.options].filter((option) => option.value && normalizePostSearchText(option.textContent).includes(query));
  list.replaceChildren();
  options.forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dropdown-item post-search-option';
    button.textContent = option.textContent;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', String(option.value === select.value));
    button.addEventListener('click', () => {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      bootstrap.Dropdown.getOrCreateInstance(document.getElementById(`post-${field}-picker`)).hide();
    });
    list.appendChild(button);
  });
  document.getElementById(emptyId).hidden = !query || options.length > 0;
  syncPostSearchableSelect(field);
}

function syncPostSearchableSelect(field) {
  const select = document.getElementById(`post-${field}`);
  const label = document.getElementById(`post-${field}-picker-label`);
  const selectedOption = select.selectedOptions[0];
  label.textContent = selectedOption?.textContent || `-- Chọn ${field === 'brand' ? 'hãng' : 'model'} --`;
}

function setupPostSearchableSelect(field) {
  const picker = document.getElementById(`post-${field}-picker`);
  const dropdown = picker.closest('.dropdown');
  const search = document.getElementById(`post-${field}-search`);
  dropdown.addEventListener('shown.bs.dropdown', () => search.focus());
  dropdown.addEventListener('hidden.bs.dropdown', () => {
    search.value = '';
    filterPostSelectOptions(`post-${field}-search`, `post-${field}`, `post-${field}-search-empty`);
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      bootstrap.Dropdown.getOrCreateInstance(picker).hide();
      picker.focus();
    }
  });
}

function toggleOtherProductField(field) {
  const select = document.getElementById(`post-${field}`);
  const input = document.getElementById(`post-${field}-other`);
  const isOther = select.value === 'Khác';
  input.hidden = !isOther;
  input.required = isOther;
  if (!isOther) {
    input.value = '';
    setPostFieldError(input, '');
  }
}

function toggleOtherConditionField() {
  const select = document.getElementById('post-condition');
  const input = document.getElementById('post-condition-other');
  const isOther = select.value === 'other';
  input.hidden = !isOther;
  input.required = isOther;
  if (!isOther) {
    input.value = '';
    setPostFieldError(input, '');
  }
}

function updatePostStepIndicators() {
  document.querySelectorAll('[data-step-indicator]').forEach((item) => {
    const step = Number(item.dataset.stepIndicator);
    item.classList.toggle('active', step === currentPostStep);
    item.classList.toggle('completed', step < currentPostStep);
    if (step === currentPostStep) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function setPostFieldError(field, message) {
  field.setCustomValidity(message);
  field.classList.toggle('is-invalid', Boolean(message));
  field.setAttribute('aria-invalid', String(Boolean(message)));
  let feedback = document.getElementById(`${field.id}-error`);
  if (!feedback && message) {
    feedback = document.createElement('div');
    feedback.id = `${field.id}-error`;
    feedback.className = 'invalid-feedback d-block';
    feedback.setAttribute('aria-live', 'polite');
    (field.closest('.input-group') || field).insertAdjacentElement('afterend', feedback);
    const descriptions = new Set((field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    descriptions.add(feedback.id);
    field.setAttribute('aria-describedby', [...descriptions].join(' '));
  }
  if (feedback) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }
}

function validatePostField(field) {
  field.setCustomValidity('');
  let message = '';
  // Bỏ qua ô "Khác" đang ẩn, nhưng vẫn kiểm tra được các bước chưa hiển thị.
  if (!field.closest('[hidden]:not(.post-step)')) {
    const value = field.value.trim();
    // Đếm ký tự Unicode như bộ kiểm tra phía API, kể cả emoji có ký tự trình bày.
    const length = [...value.replace(/([^\uFE0F\uFE0E])[\uFE0F\uFE0E]/g, '$1')].length;
    const tooShort = field.minLength > 0 && length < field.minLength;
    const tooLong = field.maxLength >= 0 && length > field.maxLength;
    if ((field.required && !value) || (value && (tooShort || tooLong)) || !field.checkValidity()) {
      message = postFieldValidationMessages[field.id] || field.validationMessage;
      if (field.id === 'post-price' && field.validity.rangeUnderflow) {
        message = 'Giá bán không được âm.';
      }
    }
  }
  setPostFieldError(field, message);
  return !message;
}

function togglePostOptionalFields() {
  for (const [group, fields] of Object.entries(postOptionalGroups)) {
    const checkbox = document.getElementById(`post-enable-${group}`);
    document.getElementById(`post-${group}-fields`).hidden = !checkbox.checked;
    checkbox.setAttribute('aria-expanded', String(checkbox.checked));
    for (const field of fields) {
      const input = document.getElementById(`post-${field.replaceAll('_', '-')}`);
      input.disabled = !checkbox.checked;
      if (!checkbox.checked) setPostFieldError(input, '');
    }
  }
}

function getPostOptionalValue(field) {
  const input = document.getElementById(`post-${field.replaceAll('_', '-')}`);
  return input.disabled ? '' : input.value.trim();
}

function togglePostWarranty() {
  const checkbox = document.getElementById('post-has-warranty');
  document.getElementById('post-warranty-fields').hidden = !checkbox.checked;
  checkbox.setAttribute('aria-expanded', String(checkbox.checked));
  for (const id of ['post-warranty-duration', 'post-warranty-policy']) {
    const field = document.getElementById(id);
    field.disabled = !checkbox.checked;
    field.required = checkbox.checked;
    if (!checkbox.checked) setPostFieldError(field, '');
  }
}

function handlePostFieldChange(event) {
  const field = event.target;
  const otherField = document.getElementById(`${field.id}-other`);
  for (const input of [field, otherField]) {
    if (input?.classList.contains('is-invalid')) validatePostField(input);
  }
  savePostDraft();
}

function focusPostError(field) {
  showPostStep(Number(field.closest('.post-step').dataset.step));
  savePostDraft();
  field.focus({ preventScroll: true });
  field.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function setPostImageError(message) {
  const feedback = document.getElementById('post-image-error');
  feedback.textContent = message;
  feedback.hidden = !message;
}

function isPostVideo(value) {
  return /\.(mp4|webm|mov)(?:[?#]|$)/i.test(typeof value === 'string' ? value : value.name);
}

function createPostMediaPreview(src, video, className = '') {
  const media = document.createElement(video ? 'video' : 'img');
  media.className = className;
  media.src = src;
  if (video) {
    media.controls = true;
    media.preload = 'metadata';
    media.playsInline = true;
    media.setAttribute('aria-label', 'Video sản phẩm');
  } else media.alt = 'Ảnh sản phẩm';
  return media;
}

function getPostImageFileError(file) {
  const extension = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase();
  const mimeByExtension = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime'
  };
  const expectedMime = mimeByExtension[extension];
  const acceptedMimeAliases = {
    jpg: ['image/jpg', 'image/pjpeg'], jpeg: ['image/jpg', 'image/pjpeg'],
    png: ['image/x-png']
  };
  const fileMime = file.type.toLowerCase();
  if (!expectedMime || (fileMime && fileMime !== expectedMime && !acceptedMimeAliases[extension]?.includes(fileMime))) {
    return `File "${file.name}" phải là ảnh JPG, PNG, WEBP, GIF hoặc video MP4, WEBM, MOV.`;
  }
  const limit = isPostVideo(file) ? 50 : 5;
  if (file.size > limit * 1024 * 1024) {
    return `File "${file.name}" vượt quá dung lượng tối đa ${limit} MB.`;
  }
  return '';
}

function normalizePostImageFile(file) {
  const extension = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase();
  const mimeByExtension = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime'
  };
  const normalizedMime = mimeByExtension[extension];
  if (!normalizedMime || file.type === normalizedMime) return file;
  return new File([file], file.name, { type: normalizedMime, lastModified: file.lastModified });
}

function validatePostImages() {
  const count = document.querySelectorAll('#existing-images-container img').length + selectedFiles.filter(file => !isPostVideo(file)).length;
  const videos = document.querySelectorAll('#existing-images-container video').length + selectedFiles.filter(isPostVideo).length;
  const message = count === 0 ? postImageSelectionError || 'Vui lòng chọn ít nhất một hình ảnh.'
    : count > 5 ? 'Bạn chỉ được tải lên tối đa 5 hình ảnh!'
      : videos > 2 ? 'Bạn chỉ được tải lên tối đa 2 video!'
        : selectedFiles.map(getPostImageFileError).find(Boolean) || '';
  setPostImageError(message);
  return !message;
}

function validatePostStep(step) {
  const section = document.querySelector(`.post-step[data-step="${step}"]`);
  let firstInvalidField = null;
  section.querySelectorAll('input:not([type="file"]):not([type="search"]), select, textarea').forEach((field) => {
    if (!validatePostField(field) && !firstInvalidField) firstInvalidField = field;
  });
  if (step === 3 && !validatePostImages()) {
    firstInvalidField = document.getElementById('post-image-error');
  }
  if (firstInvalidField) focusPostError(firstInvalidField);
  return !firstInvalidField;
}

function showPostServerErrors(errors) {
  if (!Array.isArray(errors)) return;
  const fields = {
    title: 'post-title', category_id: 'post-category', category_name: 'post-category-other',
    brand: document.getElementById('post-brand').value === 'Khác' ? 'post-brand-other' : 'post-brand',
    model: document.getElementById('post-model').value === 'Khác' ? 'post-model-other' : 'post-model',
    condition: 'post-condition', condition_detail: 'post-condition-other', price: 'post-price',
    description: 'post-description', location: 'post-location', phone_contact: 'post-phone',
    has_warranty: 'post-has-warranty', warranty_duration: 'post-warranty-duration', warranty_policy: 'post-warranty-policy',
    defect_details: 'post-defect-details', accessories: 'post-accessories', delivery_method: 'post-delivery-method',
    delivery_details: 'post-delivery-details', return_policy: 'post-return-policy', is_negotiable: 'post-is-negotiable'
  };
  let firstInvalidField = null;
  errors.forEach((error) => {
    const field = document.getElementById(fields[error.field]);
    if (!field || typeof error.msg !== 'string') return;
    setPostFieldError(field, error.msg);
    if (!firstInvalidField) firstInvalidField = field;
  });
  if (firstInvalidField) focusPostError(firstInvalidField);
}

function updatePostPreview() {
  const category = document.getElementById('post-category');
  document.getElementById('post-preview-title').textContent = document.getElementById('post-title').value.trim();
  document.getElementById('post-preview-category').textContent = category.value === 'other'
    ? document.getElementById('post-category-other').value.trim()
    : category.selectedOptions[0]?.textContent || '';
  document.getElementById('post-preview-price').textContent = PatuhiApp.formatPrice(Number(document.getElementById('post-price').value));
  document.getElementById('post-preview-description').textContent = document.getElementById('post-description').value.trim();
  document.getElementById('post-preview-details').textContent = [
    getProductFieldValue('brand') && `Hãng: ${getProductFieldValue('brand')}`,
    getProductFieldValue('model') && `Model: ${getProductFieldValue('model')}`,
    document.getElementById('post-condition').value === 'other'
      ? `Tình trạng: ${document.getElementById('post-condition-other').value.trim()}`
      : document.getElementById('post-condition').selectedOptions[0]?.textContent,
    document.getElementById('post-location').value.trim(),
    document.getElementById('post-phone').value.trim()
  ].filter(Boolean).join(' · ');
  document.getElementById('post-preview-warranty').textContent = document.getElementById('post-has-warranty').checked
    ? `Có bảo hành: ${document.getElementById('post-warranty-duration').value.trim()}\n${document.getElementById('post-warranty-policy').value.trim()}`
    : 'Không có chính sách bảo hành.';

  const delivery = document.getElementById('post-delivery-method');
  document.getElementById('post-preview-sale-details').textContent = [
    document.getElementById('post-is-negotiable').checked ? 'Giá có thể thương lượng' : '',
    ...[
      ['post-defect-details', 'Lỗi và lịch sử sửa chữa'], ['post-accessories', 'Phụ kiện đi kèm'],
      ['post-delivery-details', 'Chi tiết giao nhận'], ['post-return-policy', 'Kiểm tra và đổi trả']
    ].map(([id, label]) => {
      const input = document.getElementById(id);
      const value = input.disabled ? '' : input.value.trim();
      return value ? `${label}: ${value}` : '';
    }),
    !delivery.disabled && delivery.value ? `Giao nhận: ${delivery.selectedOptions[0].textContent}` : ''
  ].filter(Boolean).join('\n');

  const images = document.getElementById('post-preview-images');
  images.querySelectorAll('[data-preview-url]').forEach((image) => URL.revokeObjectURL(image.dataset.previewUrl));
  images.replaceChildren();
  const existingImages = [...document.querySelectorAll('#existing-images-container img, #existing-images-container video')];
  existingImages.forEach((media) => {
    const image = createPostMediaPreview(media.src, media.tagName === 'VIDEO', 'post-preview-image');
    images.appendChild(image);
  });
  selectedFiles.forEach((file) => {
    const image = createPostMediaPreview(URL.createObjectURL(file), isPostVideo(file), 'post-preview-image');
    image.dataset.previewUrl = image.src;
    images.appendChild(image);
  });
}

function getProductFieldValue(field) {
  const select = document.getElementById(`post-${field}`);
  return select.value === 'Khác'
    ? document.getElementById(`post-${field}-other`).value.trim()
    : select.value;
}

function goToPostStep(step) {
  if (step > currentPostStep) {
    for (let previousStep = 1; previousStep < step; previousStep++) {
      if (!validatePostStep(previousStep)) return;
    }
  }
  showPostStep(step);
  savePostDraft();
  document.getElementById('form-heading').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showPostStep(step) {
  if (step === 4) updatePostPreview();
  currentPostStep = step;
  document.querySelectorAll('.post-step').forEach((section) => {
    section.hidden = Number(section.dataset.step) !== step;
  });
  updatePostStepIndicators();
}

async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    const json = await res.json();
    if (json.success) {
      const select = document.getElementById('post-category');
      select.innerHTML = '<option value="">-- Chọn danh mục --</option>' +
        json.data.categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('') +
        '<option value="other">Khác</option>';
    }
  } catch (e) {
    console.error('Lỗi tải danh mục:', e);
  }
}

async function loadProductForEdit(id) {
  try {
    document.getElementById('form-heading').innerText = 'Chỉnh sửa thông tin tin đăng';
    document.getElementById('btn-submit-post').innerText = getPostSubmitLabel();

    const res = await fetch(`/api/products/${id}`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
      }
    });
    const json = await res.json();
    if (!res.ok) {
      PatuhiApp.showToast(json.message || 'Không tìm thấy sản phẩm.', 'danger');
      return;
    }

    const p = json.data.product;
    document.getElementById('post-title').value = p.title;
    document.getElementById('post-category').value = p.category_id;
    updateOtherCategoryField();
    updateBrandModelOptions();
    if (p.brand) setProductFieldValue('brand', p.brand);
    updateModelOptions();
    if (p.model) setProductFieldValue('model', p.model);
    document.getElementById('post-condition').value = p.condition;
    document.getElementById('post-condition-other').value = p.condition_detail || '';
    toggleOtherConditionField();
    document.getElementById('post-price').value = p.price;
    document.getElementById('post-phone').value = p.phone_contact || '';
    document.getElementById('post-location').value = p.location;
    document.getElementById('post-description').value = p.description;
    document.getElementById('post-has-warranty').checked = Boolean(p.has_warranty);
    document.getElementById('post-warranty-duration').value = p.warranty_duration || '';
    document.getElementById('post-warranty-policy').value = p.warranty_policy || '';
    togglePostWarranty();

    // Hiển thị các ảnh đã có
    for (const field of ['defect_details', 'accessories', 'delivery_method', 'delivery_details', 'return_policy']) {
      document.getElementById(`post-${field.replaceAll('_', '-')}`).value = p[field] || '';
    }
    document.getElementById('post-is-negotiable').checked = Boolean(p.is_negotiable);
    for (const [group, fields] of Object.entries(postOptionalGroups)) {
      document.getElementById(`post-enable-${group}`).checked = fields.some(field => Boolean(p[field]));
    }
    togglePostOptionalFields();
    if (p.images && p.images.length > 0) {
      const container = document.getElementById('existing-images-container');
      container.innerHTML = p.images.map(img => `
        <div class="preview-img-item" id="exist-img-${img.id}">
          ${isPostVideo(img.image_url) ? `<video src="${img.image_url}" controls playsinline preload="metadata" aria-label="Video sản phẩm"></video>` : `<img src="${img.image_url}" alt="Ảnh sản phẩm">`}
          <button type="button" class="btn-remove-img" onclick="markRemoveExistingImage(${img.id})">&times;</button>
        </div>
      `).join('');
    }
  } catch (err) {
    console.error('Lỗi load sửa:', err);
  }
}

function setProductFieldValue(field, value) {
  const select = document.getElementById(`post-${field}`);
  const isOption = [...select.options].some((option) => option.value === value);
  select.value = isOption ? value : 'Khác';
  toggleOtherProductField(field);
  if (!isOption) document.getElementById(`post-${field}-other`).value = value;
  syncPostSearchableSelect(field);
}

function markRemoveExistingImage(imgId) {
  removedImageIds.push(imgId);
  const elem = document.getElementById(`exist-img-${imgId}`);
  if (elem) elem.remove();
  validatePostImages();
  savePostDraft();
}

function handleImageSelection(input) {
  if (!input.files || input.files.length === 0) return;

  let selectionError = '';
  for (let i = 0; i < input.files.length; i++) {
    const file = input.files[i];
    const video = isPostVideo(file);
    const existingCount = document.querySelectorAll(`#existing-images-container ${video ? 'video' : 'img'}`).length;
    if (existingCount + selectedFiles.filter(item => isPostVideo(item) === video).length >= (video ? 2 : 5)) {
      selectionError = video ? 'Bạn chỉ được tải lên tối đa 2 video!' : 'Bạn chỉ được tải lên tối đa 5 hình ảnh!';
      continue;
    }
    const error = getPostImageFileError(file);
    if (error) {
      if (!selectionError) selectionError = error;
      continue;
    }
    selectedFiles.push(normalizePostImageFile(file));
  }
  postImageSelectionError = selectedFiles.length === 0 ? selectionError : '';
  setPostImageError(selectionError);
  if (selectionError) PatuhiApp.showToast(selectionError, 'warning');
  renderSelectedImages();
  savePostDraftImages();
  input.value = ''; // reset file input
}

function renderSelectedImages() {
  const container = document.getElementById('new-images-preview');
  container.querySelectorAll('[data-preview-url]').forEach((image) => URL.revokeObjectURL(image.dataset.previewUrl));
  container.replaceChildren();
  selectedFiles.forEach((file, index) => {
    const item = document.createElement('div');
    item.className = 'preview-img-item';
    const image = createPostMediaPreview(URL.createObjectURL(file), isPostVideo(file));
    image.dataset.previewUrl = image.src;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-remove-img';
    button.innerHTML = '&times;';
    button.addEventListener('click', () => removeSelectedFile(index));
    item.append(image, button);
    container.appendChild(item);
  });
}

function removeSelectedFile(index) {
  selectedFiles.splice(index, 1);
  renderSelectedImages();
  validatePostImages();
  savePostDraftImages();
}

function getPostSubmitLabel() {
  if (!editProductId) return 'Đăng tin ngay';
  return PatuhiApp.currentUser?.role === 'admin' ? 'Lưu thay đổi' : 'Gửi cập nhật để duyệt';
}

async function handleProductSubmit(event) {
  event.preventDefault();
  if (currentPostStep !== 4) {
    goToPostStep(currentPostStep + 1);
    return;
  }
  for (const step of [1, 2, 3]) {
    if (!validatePostStep(step)) return;
  }

  const title = document.getElementById('post-title').value.trim();
  const category_id = document.getElementById('post-category').value;
  const condition = document.getElementById('post-condition').value;
  const condition_detail = document.getElementById('post-condition-other').value.trim();
  const price = document.getElementById('post-price').value;
  const phone_contact = document.getElementById('post-phone').value.trim();
  const location = document.getElementById('post-location').value.trim();
  const description = document.getElementById('post-description').value.trim();
  const brand = getProductFieldValue('brand');
  const model = getProductFieldValue('model');

  const formData = new FormData();
  formData.append('title', title);
  if (category_id === 'other') {
    formData.append('category_name', document.getElementById('post-category-other').value.trim());
  } else {
    formData.append('category_id', category_id);
  }
  formData.append('condition', condition);
  formData.append('condition_detail', condition_detail);
  formData.append('price', price);
  formData.append('phone_contact', phone_contact);
  formData.append('location', location);
  formData.append('description', description);
  formData.append('brand', brand);
  formData.append('model', model);
  for (const field of ['defect_details', 'accessories', 'delivery_method', 'delivery_details', 'return_policy']) {
    formData.append(field, getPostOptionalValue(field));
  }
  formData.append('is_negotiable', String(document.getElementById('post-is-negotiable').checked));
  const hasWarranty = document.getElementById('post-has-warranty').checked;
  formData.append('has_warranty', String(hasWarranty));
  if (hasWarranty) {
    formData.append('warranty_duration', document.getElementById('post-warranty-duration').value.trim());
    formData.append('warranty_policy', document.getElementById('post-warranty-policy').value.trim());
  }

  // Thêm các file ảnh mới
  for (let i = 0; i < selectedFiles.length; i++) {
    formData.append('images', selectedFiles[i]);
  }

  // Thêm id ảnh cần xóa khi sửa
  if (removedImageIds.length > 0) {
    formData.append('remove_image_ids', removedImageIds.join(','));
  }

  const btnSubmit = document.getElementById('btn-submit-post');
  btnSubmit.disabled = true;
  btnSubmit.innerText = 'Đang xử lý...';
  notifyAdminEditor('admin-product-edit-busy', { busy: true });

  try {
    const url = editProductId ? `/api/products/${editProductId}` : '/api/products';
    const method = editProductId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
      },
      body: formData
    });

    const json = await res.json();
    if (res.ok) {
      await clearPostDraft();
      if (isAdminEditPopup) {
        notifyAdminEditor('admin-product-edit-saved', { id: json.data?.product?.id || editProductId });
        return;
      }
      PatuhiApp.showToast(json.message, 'success');
      setTimeout(() => {
        if (json.data && json.data.product) {
          window.location.href = `/product/${json.data.product.id}`;
        } else {
          window.location.href = '/profile';
        }
      }, 1200);
    } else {
      btnSubmit.disabled = false;
      btnSubmit.innerText = getPostSubmitLabel();
      showPostServerErrors(json.errors);
      PatuhiApp.showToast(json.errors?.[0]?.msg || json.message || 'Lỗi khi lưu tin.', 'danger');
    }
  } catch (err) {
    btnSubmit.disabled = false;
    btnSubmit.innerText = getPostSubmitLabel();
    PatuhiApp.showToast('Lỗi kết nối máy chủ.', 'danger');
  } finally {
    notifyAdminEditor('admin-product-edit-busy', { busy: false });
  }
}
