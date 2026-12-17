// Quản lý hiển thị danh sách sản phẩm, lọc, tìm kiếm và phân trang
let currentPage = 1;
const limit = 12;
let currentFeed = 'foryou';
let productRequest;

document.addEventListener('DOMContentLoaded', () => {
  document.querySelector('product-feed-tabs')?.addEventListener('feedchange', event => {
    currentFeed = event.detail.feed;
    const sortSelect = document.getElementById('filter-sort');
    if (sortSelect) {
      sortSelect.value = 'newest';
      sortSelect.disabled = currentFeed === 'video';
    }
    loadProducts(1);
  });
  loadCategories();
  loadLocations();
  loadProducts();
  loadPaidBanners();
});

async function loadLocations() {
  const citySelect = document.getElementById('search-city');
  if (!citySelect) return;
  try {
    const response = await fetch('https://provinces.open-api.vn/api/?depth=2');
    if (!response.ok) throw new Error('Không tải được danh sách địa chỉ');
    const provinces = await response.json();
    window.patuhiLocations = provinces;
    citySelect.replaceChildren(new Option('Tỉnh/thành', ''));
    provinces.forEach((province) => {
      citySelect.appendChild(new Option(province.name, province.name));
    });
  } catch (error) {
    console.warn('Không tải được danh sách tỉnh/thành:', error);
  }
}

function loadDistricts() {
  const city = document.getElementById('search-city')?.value || '';
  const districtSelect = document.getElementById('search-district');
  const province = (window.patuhiLocations || []).find((item) => item.name === city);
  if (!districtSelect) return;
  districtSelect.replaceChildren(new Option('Quận/huyện', ''));
  districtSelect.disabled = !province;
  (province?.districts || []).forEach((district) => {
    districtSelect.appendChild(new Option(district.name, district.name));
  });
}

function toggleLocationFilter() {
  const panel = document.getElementById('location-filter-panel');
  const button = document.getElementById('location-filter-toggle');
  if (!panel || !button) return;
  panel.hidden = !panel.hidden;
  button.setAttribute('aria-expanded', String(!panel.hidden));
}

function applyLocationFilter() {
  applyFilters();
  const panel = document.getElementById('location-filter-panel');
  const button = document.getElementById('location-filter-toggle');
  if (panel) panel.hidden = true;
  if (button) button.setAttribute('aria-expanded', 'false');
}

function resetLocationFilter() {
  const city = document.getElementById('search-city');
  const district = document.getElementById('search-district');
  if (city) city.value = '';
  if (district) {
    district.replaceChildren(new Option('Chọn quận huyện', ''));
    district.disabled = true;
  }
  applyLocationFilter();
}

async function loadPaidBanners() {
  const section = document.getElementById('paid-banner-section');
  const container = document.getElementById('paid-banner-list');
  if (!section || !container) return;
  try {
    const response = await fetch('/api/promotions/banners');
    const json = await response.json();
    const banners = json.data?.banners || [];
    if (!response.ok || !banners.length) return;
    banners.slice(0, 3).forEach((banner) => {
      const col = document.createElement('div');
      col.className = banners.length === 1 ? 'col-12' : 'col-12 col-md-6 col-lg-4';
      const link = document.createElement('a');
      link.className = 'paid-banner-link';
      link.href = banner.campaign_target_url;
      link.target = '_blank';
      link.rel = 'sponsored noopener noreferrer';
      link.setAttribute('aria-label', `Quảng cáo: ${banner.campaign_title || 'Đối tác Patuhi'}`);
      const image = document.createElement('img');
      image.src = banner.campaign_image_url;
      image.alt = banner.campaign_title || 'Banner quảng cáo';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => col.remove(), { once: true });
      link.appendChild(image);
      col.appendChild(link);
      container.appendChild(col);
    });
    section.classList.remove('d-none');
  } catch (error) { /* Banner không ảnh hưởng đến việc tải tin đăng. */ }
}

// 1. Tải danh sách danh mục
async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    const json = await res.json();
    if (!json.success) return;

    const cats = json.data.categories;
    const grid = document.getElementById('categories-grid');
    const filterSelect = document.getElementById('filter-category');

    if (grid) {
      grid.innerHTML = cats.map(c => `
        <div class="col">
          <a href="javascript:void(0)" onclick="selectCategory(${c.id})" class="category-card p-3 d-flex flex-column align-items-center h-100">
            <i class="bi ${c.icon || 'bi-tag'} category-icon mb-2"></i>
            <span class="small fw-semibold text-truncate w-100 text-center">${c.name}</span>
          </a>
        </div>
      `).join('');
    }

    if (filterSelect) {
      filterSelect.innerHTML = '<option value="">Tất cả danh mục</option>' + 
        cats.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    }
  } catch (e) {
    console.error('Lỗi tải danh mục:', e);
  }
}

// 2. Tải danh sách sản phẩm
async function loadProducts(page = 1) {
  productRequest?.abort();
  const controller = new AbortController();
  productRequest = controller;
  currentPage = page;
  const productList = document.getElementById('product-list');
  const emptyState = document.getElementById('empty-state');
  const totalResults = document.getElementById('total-results');
  const emptyTitle = emptyState.querySelector('h5');
  if (currentFeed === 'video') {
    productList.replaceChildren();
    emptyState.classList.remove('d-none');
    emptyTitle.textContent = 'Chưa có tin đăng video.';
    totalResults.textContent = 'Tìm thấy 0 video';
    renderPagination(0, 1);
    return;
  }
  emptyTitle.textContent = 'Không tìm thấy sản phẩm nào phù hợp!';

  const q = document.getElementById('search-input')?.value || '';
  const location = document.getElementById('search-district')?.value || document.getElementById('search-city')?.value || '';
  const category_id = document.getElementById('filter-category')?.value || '';
  const condition = document.getElementById('filter-condition')?.value || '';
  const min_price = document.getElementById('filter-min-price')?.value || '';
  const max_price = document.getElementById('filter-max-price')?.value || '';
  const selectedSort = document.getElementById('filter-sort')?.value || 'newest';
  const sort = currentFeed === 'newest' && selectedSort === 'newest' ? 'recent' : selectedSort;

  const params = new URLSearchParams({
    page,
    limit,
    sort
  });
  if (q) params.append('q', q);
  if (location) params.append('location', location);
  if (category_id) params.append('category_id', category_id);
  if (condition) params.append('condition', condition);
  if (min_price) params.append('min_price', min_price);
  if (max_price) params.append('max_price', max_price);

  try {
    const res = await fetch(`/api/products?${params.toString()}`, {
      signal: controller.signal,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
      }
    });
    const json = await res.json();
    if (controller.signal.aborted) return;
    if (!json.success) return;

    const { products, total, totalPages } = json.data;

    totalResults.innerText = `Tìm thấy ${total} sản phẩm`;

    if (!products || products.length === 0) {
      productList.innerHTML = '';
      emptyState.classList.remove('d-none');
      renderPagination(0, 1);
      return;
    }

    emptyState.classList.add('d-none');

    productList.innerHTML = products.map(product => PatuhiListingCard.render(product)).join('');

    renderPagination(totalPages, currentPage);
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error('Lỗi tải sản phẩm:', err);
  }
}

// 3. Chọn danh mục từ icon
function selectCategory(catId) {
  const catSelect = document.getElementById('filter-category');
  if (catSelect) {
    catSelect.value = catId;
    applyFilters();
  }
}

// 4. Áp dụng bộ lọc
function applyFilters() {
  const priceInputs = ['filter-min-price', 'filter-max-price']
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  for (const input of priceInputs) {
    input.setCustomValidity('');
    if (input.value !== '' && (!Number.isFinite(Number(input.value)) || Number(input.value) < 0)) {
      input.setCustomValidity('Giá lọc không được âm.');
      input.reportValidity();
      return;
    }
  }
  loadProducts(1);
}

// 5. Đặt lại bộ lọc
function resetFilters() {
  currentFeed = 'foryou';
  document.querySelector('product-feed-tabs')?.select('foryou', false);
  const searchInput = document.getElementById('search-input');
  const citySelect = document.getElementById('search-city');
  const districtSelect = document.getElementById('search-district');
  const catSelect = document.getElementById('filter-category');
  const condSelect = document.getElementById('filter-condition');
  const minPrice = document.getElementById('filter-min-price');
  const maxPrice = document.getElementById('filter-max-price');
  const sortSelect = document.getElementById('filter-sort');

  if (searchInput) searchInput.value = '';
  if (citySelect) citySelect.value = '';
  if (districtSelect) {
    districtSelect.replaceChildren(new Option('Quận/huyện', ''));
    districtSelect.value = '';
    districtSelect.disabled = true;
  }
  if (catSelect) catSelect.value = '';
  if (condSelect) condSelect.value = '';
  if (minPrice) minPrice.value = '';
  if (maxPrice) maxPrice.value = '';
  if (sortSelect) {
    sortSelect.value = 'newest';
    sortSelect.disabled = false;
  }

  loadProducts(1);
}

// 6. Xử lý Thêm / Bỏ yêu thích
async function toggleFavorite(event, productId, btn) {
  event.preventDefault();
  event.stopPropagation();

  if (!PatuhiApp.currentUser) {
    PatuhiApp.showToast('Vui lòng đăng nhập để lưu sản phẩm vào danh sách yêu thích!', 'warning');
    setTimeout(() => {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    }, 1200);
    return;
  }

  const isFavorited = btn.classList.contains('active');
  const method = isFavorited ? 'DELETE' : 'POST';

  try {
    const res = await fetch(`/api/favorites/${productId}`, {
      method,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token') || ''}`,
        'Content-Type': 'application/json'
      }
    });
    const json = await res.json();

    if (res.ok) {
      if (isFavorited) {
        btn.classList.remove('active');
        if (!btn.classList.contains('listing-card-favorite')) btn.innerHTML = '<i class="bi bi-heart"></i>';
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', 'Thêm vào yêu thích');
        btn.title = 'Thêm vào yêu thích';
        PatuhiApp.showToast('Đã xóa khỏi danh sách yêu thích.', 'info');
      } else {
        btn.classList.add('active');
        if (!btn.classList.contains('listing-card-favorite')) btn.innerHTML = '<i class="bi bi-heart-fill"></i>';
        btn.setAttribute('aria-pressed', 'true');
        btn.setAttribute('aria-label', 'Bỏ yêu thích');
        btn.title = 'Bỏ yêu thích';
        PatuhiApp.showToast('Đã thêm vào danh sách yêu thích!', 'success');
      }
    } else {
      PatuhiApp.showToast(json.message || 'Lỗi thao tác yêu thích', 'danger');
    }
  } catch (err) {
    PatuhiApp.showToast('Lỗi kết nối máy chủ.', 'danger');
  }
}

// 7. Render phân trang
function renderPagination(totalPages, activePage) {
  const container = document.getElementById('pagination-container');
  if (!container || totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = '<ul class="pagination shadow-sm">';
  html += `
    <li class="page-item ${activePage === 1 ? 'disabled' : ''}">
      <button class="page-link" onclick="loadProducts(${activePage - 1})"><i class="bi bi-chevron-left"></i></button>
    </li>
  `;

  for (let i = 1; i <= totalPages; i++) {
    html += `
      <li class="page-item ${i === activePage ? 'active' : ''}">
        <button class="page-link" onclick="loadProducts(${i})">${i}</button>
      </li>
    `;
  }

  html += `
    <li class="page-item ${activePage === totalPages ? 'disabled' : ''}">
      <button class="page-link" onclick="loadProducts(${activePage + 1})"><i class="bi bi-chevron-right"></i></button>
    </li>
  `;
  html += '</ul>';

  container.innerHTML = html;
}
