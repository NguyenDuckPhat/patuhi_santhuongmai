class ProductFeedTabs extends HTMLElement {
  connectedCallback() {
    if (this.querySelector('[role="tab"]')) return;
    this.setAttribute('role', 'tablist');
    this.setAttribute('aria-label', 'Phân loại sản phẩm');
    this.innerHTML = `
      <div class="product-feed-tab-wrap" role="presentation">
        <button type="button" id="tab-foryou" class="product-feed-tab" role="tab" aria-selected="true" aria-controls="product-feed-panel" tabindex="0" data-feed="foryou">Dành cho bạn</button>
      </div>
      <div class="product-feed-tab-wrap" role="presentation">
        <button type="button" id="tab-newest" class="product-feed-tab" role="tab" aria-selected="false" aria-controls="product-feed-panel" tabindex="-1" data-feed="newest">Mới nhất</button>
      </div>
      <div class="product-feed-tab-wrap" role="presentation">
        <button type="button" id="tab-video" class="product-feed-tab" role="tab" aria-selected="false" aria-controls="product-feed-panel" tabindex="-1" data-feed="video">Video</button>
        <svg class="product-feed-video-glyph" viewBox="0 0 9 18.39" fill="none" aria-hidden="true"><path d="M2 6.2 7 9.2 2 12.2Z" fill="currentColor"/></svg>
      </div>`;
    this.addEventListener('click', event => {
      const button = event.target.closest('[role="tab"]');
      if (button) this.select(button.dataset.feed);
    });
    this.addEventListener('keydown', event => {
      const tabs = [...this.querySelectorAll('[role="tab"]')];
      const index = tabs.indexOf(event.target);
      if (index < 0) return;
      const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].focus();
      this.select(tabs[next].dataset.feed);
    });
  }

  select(feed, notify = true) {
    const selected = this.querySelector(`[data-feed="${feed}"]`);
    if (!selected) return;
    const changed = selected.getAttribute('aria-selected') !== 'true';
    this.querySelectorAll('[role="tab"]').forEach(button => {
      const active = button === selected;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    document.getElementById('product-feed-panel')?.setAttribute('aria-labelledby', selected.id);
    if (notify && changed) this.dispatchEvent(new CustomEvent('feedchange', { detail: { feed }, bubbles: true }));
  }
}

customElements.define('product-feed-tabs', ProductFeedTabs);
