(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const arrow = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true"><g fill="currentColor"><path d="M8.06 4.68C8.37 4.37 8.88 4.37 9.19 4.68L15.94 11.43C16.25 11.75 16.25 12.25 15.94 12.56L9.19 19.31C8.88 19.63 8.37 19.63 8.06 19.31C7.75 19 7.75 18.5 8.06 18.18L14.24 12L8.06 5.81C7.75 5.5 7.75 5 8.06 4.68Z"/></g></svg>';
  const heart = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true"><path d="M16.81 3C17.58 2.99 18.34 3.14 19.05 3.43C19.77 3.72 20.41 4.15 20.96 4.7C21.5 5.24 21.93 5.89 22.23 6.6C22.52 7.32 22.66 8.08 22.66 8.85C22.65 9.62 22.49 10.38 22.19 11.09C21.89 11.79 21.45 12.43 20.9 12.96L20.9 12.96L12.71 21.15C12.52 21.34 12.26 21.45 12 21.45C11.73 21.45 11.48 21.34 11.29 21.15L3.1 12.96C2.01 11.87 1.4 10.4 1.4 8.86C1.4 7.32 2.01 5.85 3.1 4.76C4.19 3.67 5.66 3.06 7.2 3.06C8.74 3.06 10.21 3.67 11.3 4.76L12 5.46L12.7 4.76C13.23 4.21 13.87 3.77 14.57 3.47C15.28 3.17 16.04 3.01 16.81 3ZM3.4 8.86C3.4 9.87 3.8 10.83 4.51 11.55L12 19.03L19.5 11.53L19.63 11.4C19.93 11.08 20.17 10.71 20.35 10.3C20.55 9.84 20.65 9.34 20.66 8.83C20.66 8.33 20.57 7.83 20.37 7.36C20.18 6.89 19.9 6.47 19.54 6.11C19.19 5.76 18.76 5.47 18.3 5.28C17.83 5.09 17.33 5 16.82 5C16.32 5 15.82 5.11 15.36 5.31C14.95 5.48 14.58 5.73 14.26 6.03L14.12 6.16C14.12 6.16 14.12 6.17 14.11 6.17L12.71 7.58C12.32 7.97 11.68 7.97 11.29 7.58L9.89 6.17C9.17 5.46 8.21 5.06 7.2 5.06C6.25 5.06 5.35 5.41 4.65 6.04L4.51 6.17C3.8 6.89 3.4 7.85 3.4 8.86Z" fill="currentColor"/></svg>';
  const location = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><g fill="currentColor"><g clip-path="url(#viewer-location-clip)"><path fill-rule="evenodd" clip-rule="evenodd" d="M11.6 22.4C11.6 22.4 11.6 22.4 12 21.83L12.2 22.11L12.4 22.4C12.16 22.57 11.84 22.57 11.6 22.4ZM11.6 22.4L11.8 22.11L12 21.83C12.4 22.4 12.4 22.4 12.4 22.4L12.4 22.4L12.41 22.39L12.43 22.38C12.44 22.37 12.47 22.35 12.5 22.33C12.56 22.29 12.64 22.22 12.75 22.14C12.96 21.98 13.26 21.74 13.63 21.43C14.35 20.82 15.31 19.93 16.28 18.82C18.19 16.61 20.2 13.45 20.2 9.82C20.2 7.65 19.34 5.56 17.8 4.03C16.26 2.49 14.17 1.63 12 1.63C9.83 1.63 7.74 2.49 6.2 4.03C4.66 5.56 3.8 7.65 3.8 9.82C3.8 13.45 5.81 16.61 7.72 18.82C8.69 19.93 9.65 20.82 10.37 21.43C10.74 21.74 11.04 21.98 11.25 22.14C11.36 22.22 11.44 22.29 11.5 22.33C11.53 22.35 11.56 22.37 11.57 22.38L11.59 22.39L11.6 22.4L11.6 22.4ZM12 6.13C9.96 6.13 8.3 7.78 8.3 9.82C8.3 11.87 9.96 13.53 12 13.53C14.04 13.53 15.7 11.87 15.7 9.82C15.7 7.78 14.04 6.13 12 6.13Z"/></g><defs><clipPath id="viewer-location-clip"><rect width="24" height="24" fill="#FFF" transform="translate(0 .07)"/></clipPath></defs></g></svg>';
  const fallback = '/images/product-placeholder.svg';
  const safeImage = value => {
    try { const url = new URL(value || fallback, window.location.origin); return ['http:', 'https:'].includes(url.protocol) ? escape(url.href) : fallback; }
    catch { return fallback; }
  };
  let related = [];
  let modal;
  let opener;
  let sending = false;
  const condition = product => ({ new: 'Mới 100%', like_new: 'Như mới 99%', used: 'Đã qua sử dụng', other: product.condition_detail || 'Tình trạng khác' })[product.condition] || 'Đã qua sử dụng';

  function init() {
    modal = document.createElement('div');
    modal.id = 'productImageViewer';
    modal.className = 'modal fade';
    modal.tabIndex = -1;
    modal.setAttribute('aria-label', 'Xem ảnh và thông tin sản phẩm');
    modal.innerHTML = `<div class="modal-dialog"><div class="modal-content">
      <div class="image-viewer-stage">
        <button type="button" class="image-viewer-close" data-bs-dismiss="modal" aria-label="Đóng xem ảnh"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        <img id="viewer-image" alt="">
        <video id="viewer-video" controls playsinline preload="metadata" aria-label="Video sản phẩm" hidden></video>
        <button type="button" class="image-viewer-arrow image-viewer-prev" aria-label="Ảnh trước">${arrow}</button>
        <button type="button" class="image-viewer-arrow image-viewer-next" aria-label="Ảnh tiếp theo">${arrow}</button>
        <span class="image-viewer-counter" role="status" aria-live="polite"></span>
      </div><aside class="image-viewer-info" aria-label="Thông tin sản phẩm"></aside>
    </div></div>`;
    document.body.appendChild(modal);
    modal.querySelector('.image-viewer-prev').onclick = () => move(-1);
    modal.querySelector('.image-viewer-next').onclick = () => move(1);
    modal.addEventListener('keydown', event => {
      if (event.target.matches('input, textarea, video') || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    modal.addEventListener('hide.bs.modal', () => modal.querySelector('#viewer-video').pause());
    modal.addEventListener('hidden.bs.modal', () => {
      document.body.classList.remove('image-viewer-open');
      opener?.focus({ preventScroll: true });
    });
  }

  function syncImage() {
    const image = modal.querySelector('#viewer-image');
    const video = modal.querySelector('#viewer-video');
    const url = productGalleryImages[currentProductImageIndex];
    const isVideo = isProductGalleryVideo(url);
    video.pause();
    image.hidden = isVideo;
    video.hidden = !isVideo;
    if (isVideo) {
      if (video.getAttribute('src') !== url) video.src = url;
    } else {
      video.removeAttribute('src');
      video.load();
      image.src = url;
    }
    image.alt = `${currentProduct.title} — ảnh ${currentProductImageIndex + 1}`;
    image.onerror = () => { image.onerror = null; image.src = fallback; };
    modal.querySelector('.image-viewer-counter').textContent = `${currentProductImageIndex + 1} / ${productGalleryImages.length}`;
    modal.querySelectorAll('.image-viewer-arrow').forEach(button => { button.hidden = productGalleryImages.length < 2; });
  }

  function move(direction) {
    showProductImage(currentProductImageIndex + direction, { animate: false });
    syncImage();
  }

  function renderInfo() {
    const product = currentProduct;
    const seller = product.seller || {};
    const sellerName = seller.full_name || seller.username || 'Người bán';
    const profile = `/profile?profile=${Number(seller.id || product.user_id)}`;
    const phone = product.phone_contact || seller.phone || '';
    const masked = phone ? `${phone.slice(0, Math.max(0, phone.length - 4))}****` : '';
    const isOwner = product.is_owner || Number(PatuhiApp.currentUser?.id) === Number(product.user_id);
    const prompts = ['Có kèm phụ kiện không bạn?', 'Đã sửa chữa gì chưa bạn?', 'Còn bảo hành không bạn?', 'Bạn có ship không?'];
    modal.querySelector('.image-viewer-info').innerHTML = `<div class="viewer-info-block">
      <div class="viewer-seller"><div class="viewer-seller-identity">
        <a class="viewer-seller-avatar" href="${profile}" aria-label="Xem trang ${escape(sellerName)}"><span>${escape(Array.from(sellerName)[0])}</span>${seller.avatar ? `<img src="${safeImage(seller.avatar)}" alt="Ảnh đại diện ${escape(sellerName)}" onerror="this.hidden=true">` : ''}</a>
        <div class="viewer-seller-copy"><a class="viewer-seller-name" href="${profile}">${escape(sellerName)}</a><span class="viewer-seller-activity">${escape(document.getElementById('seller-activity').textContent)}</span></div>
      </div><a class="viewer-pill viewer-profile" href="${profile}">Xem trang</a></div>
       <div class="viewer-title-row"><div class="viewer-title-copy"><h2 class="viewer-title">${escape(product.title)}</h2><span class="viewer-condition">${escape(condition(product))}</span></div>${isOwner ? '' : `<button type="button" class="viewer-favorite" aria-label="Lưu tin yêu thích" aria-pressed="${Boolean(product.is_favorited)}">${heart}</button>`}</div>
      <p class="viewer-price">${escape(PatuhiApp.formatPrice(product.price))}</p>
      <p class="viewer-description">${escape(product.description)}</p><button type="button" class="viewer-description-toggle" aria-expanded="false">Xem thêm</button>
      <div class="viewer-contact">${phone ? `<button type="button" class="viewer-pill viewer-phone">Hiện số ${escape(masked)}</button>` : ''}${!isOwner ? '<button type="button" class="viewer-pill viewer-chat">Chat</button>' : ''}</div>
      ${!isOwner ? `<form class="viewer-message-form"><input class="viewer-message-input" maxlength="1000" required aria-label="Nhắn tin cho người bán" placeholder="💬  Nhắn tin hỏi mua hàng..."><button class="viewer-send" type="submit" aria-label="Gửi tin nhắn"><img src="https://static.chotot.com/storage/chotot-icons/svg/ic_send.svg" alt=""></button></form>
      <div class="viewer-suggestions-wrap"><div class="viewer-suggestions">${prompts.map(prompt => `<button type="button">${prompt}</button>`).join('')}</div><button type="button" class="viewer-suggestions-next" aria-label="Xem câu hỏi tiếp theo">${arrow}</button></div>` : ''}
      <section class="viewer-related"><h2>Tin đăng tương tự</h2><div class="viewer-related-list">${related.length ? related.map(item => {
        const image = item.images?.find(image => image.is_primary) || item.images?.[0];
        return `<a class="viewer-related-item" href="/product/${Number(item.id)}"><img src="${safeImage(image?.image_url)}" alt="${escape(item.title)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'"><div class="viewer-related-copy"><span class="viewer-related-title">${escape(item.title)}</span><div class="viewer-related-condition"><span>${escape(condition(item))}</span>${item.has_warranty && item.warranty_duration ? `<span>${escape(item.warranty_duration)}</span>` : ''}</div><div class="viewer-related-price">${escape(PatuhiApp.formatPrice(item.price))}</div><div class="viewer-related-location">${location}<div>${String(item.location || '').split(',').map(part => `<span>${escape(part.trim())}</span>`).join('')}</div></div></div></a>`;
      }).join('') : '<p>Chưa có tin đăng tương tự.</p>'}</div></section>
    </div>`;
    const description = modal.querySelector('.viewer-description');
    const toggle = modal.querySelector('.viewer-description-toggle');
    toggle.onclick = () => {
      const expanded = description.classList.toggle('is-expanded');
      toggle.textContent = expanded ? 'Thu gọn' : 'Xem thêm';
      toggle.setAttribute('aria-expanded', String(expanded));
    };
    modal.querySelector('.viewer-phone')?.addEventListener('click', event => { event.currentTarget.textContent = phone; revealPhone(); });
    modal.querySelector('.viewer-chat')?.addEventListener('click', startChatWithSeller);
     modal.querySelector('.viewer-favorite')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await handleDetailFavorite(); button.setAttribute('aria-pressed', String(Boolean(product.is_favorited))); }
      finally { button.disabled = false; }
     });
    modal.querySelector('.viewer-message-form')?.addEventListener('submit', sendMessage);
    modal.querySelectorAll('.viewer-suggestions button').forEach(button => {
      button.onclick = () => {
        const input = modal.querySelector('.viewer-message-input');
        input.value = button.textContent;
        input.focus();
      };
    });
    modal.querySelector('.viewer-suggestions-next')?.addEventListener('click', () => modal.querySelector('.viewer-suggestions').scrollBy({ left: 220, behavior: 'smooth' }));
  }

  async function sendMessage(event) {
    event.preventDefault();
    const input = modal.querySelector('.viewer-message-input');
    const content = input.value.trim();
    if (!content || sending) return;
    if (!PatuhiApp.currentUser) return startChatWithSeller();
    sending = true;
    const button = modal.querySelector('.viewer-send');
    button.disabled = true;
    try {
      const headers = { Authorization: `Bearer ${localStorage.getItem('token') || ''}`, 'Content-Type': 'application/json' };
      const response = await fetch('/api/chat/conversations', { method: 'POST', headers, body: JSON.stringify({ productId: currentProduct.id }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.message || 'Không thể mở cuộc trò chuyện.');
      const id = json.data.conversationId;
      const productImage = (currentProduct.images || []).find(item => item.is_primary) || (currentProduct.images || [])[0];
      const attachment = `[PatuhiProduct]${JSON.stringify({ id: currentProduct.id, title: currentProduct.title, price: currentProduct.price, image: productImage?.image_url || '' })}`;
      const sent = await fetch(`/api/chat/conversations/${id}/messages`, { method: 'POST', headers, body: JSON.stringify({ content: `${attachment}\n${content}` }) });
      const result = await sent.json();
      if (!sent.ok) throw new Error(result.message || 'Không gửi được tin nhắn.');
      input.value = '';
      window.location.href = `/chat?conversationId=${encodeURIComponent(id)}`;
    } catch (error) { PatuhiApp.showToast(error.message, 'danger'); }
    finally { sending = false; button.disabled = false; }
  }

  window.ProductImageViewer = {
    setRelated(products) { related = products || []; },
    open(trigger) {
      if (!currentProduct || !productGalleryImages.length) return;
      if (!modal) init();
      opener = trigger;
      document.getElementById('detail-main-video').pause();
      renderInfo();
      syncImage();
      document.body.classList.add('image-viewer-open');
      bootstrap.Modal.getOrCreateInstance(modal).show(trigger);
    }
  };
})();
