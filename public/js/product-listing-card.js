(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const fallback = 'https://static.chotot.com/storage/default_images/c2c_ad_image.jpg';
  const heartOutline = '<path d="M16.81 3C17.58 2.99 18.34 3.14 19.05 3.43C19.77 3.72 20.41 4.15 20.96 4.7C21.5 5.24 21.93 5.89 22.23 6.6C22.52 7.32 22.66 8.08 22.66 8.85C22.65 9.62 22.49 10.38 22.19 11.09C21.89 11.79 21.45 12.43 20.9 12.96L20.9 12.96L12.71 21.15C12.52 21.34 12.26 21.45 12 21.45C11.73 21.45 11.48 21.34 11.29 21.15L3.1 12.96C2.01 11.87 1.4 10.4 1.4 8.86C1.4 7.32 2.01 5.85 3.1 4.76C4.19 3.67 5.66 3.06 7.2 3.06C8.74 3.06 10.21 3.67 11.3 4.76L12 5.46L12.7 4.76C13.23 4.21 13.87 3.77 14.57 3.47C15.28 3.17 16.04 3.01 16.81 3ZM3.4 8.86C3.4 9.87 3.8 10.83 4.51 11.55L12 19.03L19.5 11.53L19.63 11.4C19.93 11.08 20.17 10.71 20.35 10.3C20.55 9.84 20.65 9.34 20.66 8.83C20.66 8.33 20.57 7.83 20.37 7.36C20.18 6.89 19.9 6.47 19.54 6.11C19.19 5.76 18.76 5.47 18.3 5.28C17.83 5.09 17.33 5 16.82 5C16.32 5 15.82 5.11 15.36 5.31C14.95 5.48 14.58 5.73 14.26 6.03L14.12 6.16C14.12 6.16 14.12 6.17 14.11 6.17L12.71 7.58C12.32 7.97 11.68 7.97 11.29 7.58L9.89 6.17C9.17 5.46 8.21 5.06 7.2 5.06C6.25 5.06 5.35 5.41 4.65 6.04L4.51 6.17C3.8 6.89 3.4 7.85 3.4 8.86Z" fill="currentColor"/>';
  const heartFill = '<path d="M16.81 3C17.58 2.99 18.34 3.14 19.05 3.43C19.77 3.72 20.41 4.15 20.96 4.7C21.5 5.24 21.93 5.89 22.23 6.6C22.52 7.32 22.66 8.08 22.66 8.85C22.65 9.62 22.49 10.38 22.19 11.09C21.89 11.79 21.45 12.43 20.9 12.96L12.71 21.15C12.52 21.34 12.26 21.45 12 21.45C11.73 21.45 11.48 21.34 11.29 21.15L3.1 12.96C2.01 11.87 1.4 10.4 1.4 8.86C1.4 7.32 2.01 5.85 3.1 4.76C4.19 3.67 5.66 3.06 7.2 3.06C8.74 3.06 10.21 3.67 11.3 4.76L12 5.46L12.7 4.76C13.23 4.21 13.87 3.77 14.57 3.47C15.28 3.17 16.04 3.01 16.81 3Z" fill="currentColor"/>';
  const photo = '<path fill-rule="evenodd" clip-rule="evenodd" d="M10.75 8.06C10.75 9.55 9.55 10.75 8.06 10.75C6.58 10.75 5.38 9.55 5.38 8.06C5.38 6.58 6.58 5.38 8.06 5.38C9.55 5.38 10.75 6.58 10.75 8.06Z" fill="currentColor"/><path fill-rule="evenodd" clip-rule="evenodd" d="M17.63 22C20.04 22 22 20.04 22 17.63V6.38C22 3.96 20.04 2 17.63 2H6.38C3.96 2 2 3.96 2 6.38V17.63C2 20.04 3.96 22 6.38 22H17.63ZM20 6.38C20 5.06 18.94 4 17.63 4H6.38C5.06 4 4 5.06 4 6.38V17.63C4 17.75 4.01 17.87 4.03 17.99L7.92 14.11L7.99 14.04C8.39 13.72 8.97 13.74 9.33 14.11L10.88 15.65L15.23 11.29L15.31 11.22C15.7 10.9 16.28 10.93 16.64 11.29L20 14.65V6.38Z" fill="currentColor"/>';
  const play = '<path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h7.2a2.5 2.5 0 0 1 2.5 2.5v.7l3.1-1.8a1.5 1.5 0 0 1 2.2 1.3v7.6a1.5 1.5 0 0 1-2.2 1.3l-3.1-1.8v.7a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5v-8Z" fill="currentColor"/><path d="m9 7.8 5.2 3.2L9 14.2V7.8Z" fill="currentColor"/>';
  const location = '<path fill-rule="evenodd" clip-rule="evenodd" d="M11.87 6.73C11.87 7.55 11.56 8.38 11.16 9.15C10.75 9.92 10.22 10.67 9.69 11.32C9.17 11.96 8.64 12.52 8.25 12.91C8.06 13.11 7.89 13.27 7.78 13.38C7.72 13.43 7.67 13.48 7.64 13.51L7.62 13.52L7.6 13.54L7.59 13.55L7.2 13.9L6.81 13.55L6.8 13.54L6.78 13.52L6.76 13.51C6.73 13.48 6.68 13.43 6.62 13.38C6.51 13.27 6.34 13.11 6.15 12.91C5.76 12.52 5.23 11.96 4.71 11.32C4.18 10.67 3.65 9.92 3.24 9.15C2.84 8.38 2.53 7.55 2.53 6.73C2.53 4.14 4.62 2.03 7.2 2.03C9.78 2.03 11.87 4.14 11.87 6.73ZM7.2 8.45C8.25 8.45 9.09 7.6 9.09 6.55C9.09 5.51 8.25 4.66 7.2 4.66C6.15 4.66 5.31 5.51 5.31 6.55C5.31 7.6 6.15 8.45 7.2 8.45Z" fill="#C0C0C0"/>';
  const more = '<path d="M13.78 11.99C13.78 11.01 12.98 10.21 12 10.21C11.02 10.21 10.22 11.01 10.22 11.99C10.22 12.98 11.02 13.77 12 13.77C12.98 13.77 13.78 12.98 13.78 11.99Z" fill="currentColor"/><path d="M13.78 4.78C13.78 3.8 12.98 3 12 3C11.02 3 10.22 3.8 10.22 4.78C10.22 5.77 11.02 6.56 12 6.56C12.98 6.56 13.78 5.77 13.78 4.78Z" fill="currentColor"/><path d="M13.78 19.22C13.78 18.23 12.98 17.44 12 17.44C11.02 17.44 10.22 18.23 10.22 19.22C10.22 20.2 11.02 21 12 21C12.98 21 13.78 20.2 13.78 19.22Z" fill="currentColor"/>';
  const svg = (paths, size, className = '', viewBox = '0 0 24 24') => `<svg class="${className}" viewBox="${viewBox}" width="${size}" height="${size}" fill="none" aria-hidden="true">${paths}</svg>`;

  window.PatuhiListingCard = {
    render(product) {
      const id = Number(product.id);
      const images = product.images || [];
       const isVideo = item => /\.(mp4|webm|mov)(?:[?#]|$)/i.test(item?.image_url || '');
       const image = images.find(item => item.is_primary && !isVideo(item)) || images.find(item => !isVideo(item));
       const imageUrl = image?.image_url || fallback;
       const imageCount = images.filter(item => !isVideo(item)).length;
       const videoCount = images.filter(isVideo).length;
      const condition = { new: 'Mới 100%', like_new: 'Như mới 99%', used: 'Đã qua sử dụng', other: product.condition_detail || 'Tình trạng khác' }[product.condition] || '';
      const detail = [product.brand, product.model, condition].filter(Boolean).join(' - ');
      const locations = String(product.location || '').split(',').map(value => value.trim()).filter(Boolean);
      const favoriteLabel = product.is_favorited ? 'Bỏ yêu thích' : 'Thêm vào yêu thích';
      const now = new Date();
      const promotion = new Date(product.vip_until) > now ? 'VIP' : new Date(product.featured_until) > now ? 'Nổi bật' : '';
      return `<article class="listing-card"><div class="listing-card-inner">
        <div class="listing-card-media">
          <a class="listing-card-thumbnail" href="/product/${id}" aria-label="${escape(product.title)}">
            <img class="listing-card-image" src="${escape(imageUrl)}" alt="${escape(product.title)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'">
            ${promotion ? `<span class="listing-card-promotion">${promotion}</span>` : ''}
            ${product.is_out_of_stock ? '<span class="listing-card-stock">Đã hết hàng</span>' : ''}
             <div class="listing-card-photo-footer"><span class="listing-card-date">${escape(PatuhiApp.formatTimeAgo(product.created_at || product.createdAt))}</span><div class="listing-card-photo-count" aria-label="${imageCount} ảnh${videoCount ? `, ${videoCount} video` : ''}">${imageCount ? `<span class="listing-card-media-count">${svg(photo, 15)}<b>${imageCount}</b></span>` : ''}${videoCount ? `<span class="listing-card-media-count listing-card-video-count">${svg(play, 15)}<b>${videoCount}</b></span>` : ''}</div></div>
          </a>
          <div class="listing-card-save"><button class="listing-card-favorite ${product.is_favorited ? 'active' : ''}" type="button" onclick="toggleFavorite(event, ${id}, this)" aria-label="${favoriteLabel}" title="${favoriteLabel}" aria-pressed="${Boolean(product.is_favorited)}">${svg(heartOutline, 24, 'listing-card-heart-outline')}${svg(heartFill, 24, 'listing-card-heart-fill')}</button></div>
        </div>
        <div class="listing-card-content"><div class="listing-card-copy">
          <a class="listing-card-title" href="/product/${id}" title="${escape(product.title)}">${escape(product.title)}</a>
          <div class="listing-card-condition-wrapper"><span class="listing-card-condition" title="${escape(detail)}">${escape(detail)}</span></div>
          ${Number(product.price) === 0 ? '<span class="listing-card-giveaway"><i class="listing-card-giveaway-icon" aria-hidden="true"></i><span class="listing-card-giveaway-text">Cho tặng</span></span>' : `<span class="listing-card-price">${escape(PatuhiApp.formatPrice(product.price))}</span>`}
        </div>
        <div class="listing-card-footer"><div class="listing-card-location-wrapper">${svg(location, 15, '', '0 0 15 15')}<span class="listing-card-location" title="${escape(product.location)}"><span>${escape(locations[0] || 'Chưa cập nhật')}</span>${locations.length > 1 ? `<span>${escape(locations.slice(1).join(', '))}</span>` : ''}</span></div>
          <div class="listing-card-feedback dropdown"><button class="listing-card-more" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Tùy chọn tin đăng">${svg(more, 20)}</button><ul class="dropdown-menu dropdown-menu-end">${['Không đúng nhu cầu', 'Tin đã xem rồi', 'Xa khu vực đang sống'].map(reason => `<li><button class="dropdown-item" type="button" data-hide-listing>${reason}</button></li>`).join('')}</ul></div>
        </div></div>
      </div></article>`;
    }
  };

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-hide-listing]');
    if (!button) return;
    button.closest('.listing-card')?.remove();
    PatuhiApp.showToast('Đã ẩn tin này trong lần xem hiện tại.', 'success');
  });
})();
