(() => {
  if (document.getElementById('patuhi-ai-chat')) return;

  const storageKey = 'patuhi-ai-chat-state';
  const history = [];
  let savedMessages = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || '{}');
    if (Array.isArray(saved.history)) history.push(...saved.history.slice(-8));
    if (Array.isArray(saved.messages)) savedMessages = saved.messages.slice(-30);
  } catch (_) {
    // sessionStorage may be unavailable in private/restricted browser contexts.
  }
  const widget = document.createElement('div');
  widget.id = 'patuhi-ai-chat';
  widget.className = 'patuhi-ai-chat';
  widget.innerHTML = `
    <section class="patuhi-ai-panel" id="patuhi-ai-panel" aria-label="Trợ lý AI Patuhi" hidden>
      <header class="patuhi-ai-header">
        <div class="patuhi-ai-avatar" aria-hidden="true"><i class="bi bi-stars"></i></div>
        <div class="patuhi-ai-heading">
          <strong>Trợ lý AI Patuhi</strong>
          <span>Tư vấn &amp; tìm sản phẩm</span>
        </div>
        <button class="patuhi-ai-close" type="button" aria-label="Đóng khung chat"><i class="bi bi-x-lg"></i></button>
      </header>
      <div class="patuhi-ai-messages" id="patuhi-ai-messages" aria-live="polite" aria-relevant="additions">
        <div class="patuhi-ai-message patuhi-ai-message-assistant">
          <div class="patuhi-ai-bubble">Chào bro! Mình có thể tư vấn hoặc tìm sản phẩm theo giá, tình trạng và khu vực.</div>
          <div class="patuhi-ai-suggestions">
            <button type="button" data-prompt="Tìm điện thoại dưới 5 triệu">Tìm điện thoại dưới 5 triệu</button>
            <button type="button" data-prompt="Cách mua bán an toàn trên Patuhi?">Mẹo mua bán an toàn</button>
          </div>
        </div>
      </div>
      <form class="patuhi-ai-form" id="patuhi-ai-form">
        <label class="visually-hidden" for="patuhi-ai-input">Tin nhắn cho trợ lý AI Patuhi</label>
        <input id="patuhi-ai-input" type="text" maxlength="1000" autocomplete="off" placeholder="Nhập câu hỏi hoặc món cần tìm...">
        <button type="submit" aria-label="Gửi tin nhắn"><i class="bi bi-send-fill"></i></button>
      </form>
      <div class="patuhi-ai-footnote">AI có thể trả lời chưa chính xác. Hãy kiểm tra thông tin sản phẩm.</div>
    </section>
    <button class="patuhi-ai-launcher" type="button" aria-label="Mở trợ lý AI Patuhi" aria-expanded="false" aria-controls="patuhi-ai-panel">
      <i class="bi bi-stars" aria-hidden="true"></i><span>Trợ lý AI</span>
    </button>
  `;
  document.body.appendChild(widget);

  const panel = widget.querySelector('#patuhi-ai-panel');
  const launcher = widget.querySelector('.patuhi-ai-launcher');
  const closeButton = widget.querySelector('.patuhi-ai-close');
  const messageList = widget.querySelector('#patuhi-ai-messages');
  const form = widget.querySelector('#patuhi-ai-form');
  const input = widget.querySelector('#patuhi-ai-input');
  const sendButton = form.querySelector('button');

  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  };

  const scrollToLatest = () => {
    messageList.scrollTop = messageList.scrollHeight;
  };

  const saveState = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ history: history.slice(-8), messages: savedMessages.slice(-30) }));
    } catch (_) {}
  };

  const addMessage = (text, role, products = []) => {
    const wrapper = document.createElement('div');
    wrapper.className = `patuhi-ai-message ${role === 'user' ? 'patuhi-ai-message-user' : 'patuhi-ai-message-assistant'}`;
    const bubble = document.createElement('div');
    bubble.className = 'patuhi-ai-bubble';
    bubble.textContent = text;
    wrapper.appendChild(bubble);
    messageList.appendChild(wrapper);
    if (role === 'user' || text !== 'Đang xem nhu cầu của bro...') {
      savedMessages.push({ role, text, products: role === 'assistant' ? products : [] });
      savedMessages = savedMessages.slice(-30);
      saveState();
    }
    scrollToLatest();
    return { wrapper, bubble };
  };

  const formatPrice = (price) => `${new Intl.NumberFormat('vi-VN').format(Number(price) || 0)} ₫`;

  const appendProducts = (container, products) => {
    if (!Array.isArray(products) || !products.length) return;

    const cards = document.createElement('div');
    cards.className = 'patuhi-ai-products';
    products.forEach((product) => {
      const card = document.createElement('a');
      card.className = 'patuhi-ai-product';
      card.href = `/product/${encodeURIComponent(product.id)}`;

      const image = document.createElement('img');
      const primary = product.images?.find(item => item.is_primary) || product.images?.[0];
      const imageUrl = primary?.image_url || '/images/product-placeholder.svg';
      image.src = imageUrl.startsWith('/uploads/') || imageUrl.startsWith('https://')
        ? imageUrl
        : '/images/product-placeholder.svg';
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => { image.src = '/images/product-placeholder.svg'; };

      const details = document.createElement('span');
      details.className = 'patuhi-ai-product-details';
      const title = document.createElement('strong');
      title.textContent = product.title || 'Sản phẩm Patuhi';
      const price = document.createElement('b');
      price.textContent = formatPrice(product.price);
      const location = document.createElement('small');
      location.textContent = [product.category?.name, product.location].filter(Boolean).join(' · ');
      details.append(title, price, location);
      card.append(image, details);
      cards.appendChild(card);
    });

    container.appendChild(cards);
    scrollToLatest();
  };

  const messagesToRestore = savedMessages;
  savedMessages = [];
  messagesToRestore.forEach(({ text, role, products }) => {
    const message = addMessage(text, role);
    appendProducts(message.wrapper, products);
  });

  const sendMessage = async (rawMessage) => {
    const message = rawMessage.trim();
    if (!message || sendButton.disabled) return;

    addMessage(message, 'user');
    input.value = '';
    input.disabled = true;
    sendButton.disabled = true;
    const pending = addMessage('Đang xem nhu cầu của bro...', 'assistant');
    pending.wrapper.classList.add('patuhi-ai-pending');

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history: history.slice(-8) })
      });
      const result = await response.json().catch(() => ({}));
      pending.wrapper.remove();

      if (!response.ok || !result.success) {
        addMessage(result.message || 'Không gửi được tin nhắn. Bro thử lại nhé.', 'assistant');
        return;
      }

      const data = result.data || {};
      const responseText = data.reply || 'Mình chưa có câu trả lời phù hợp. Bro thử hỏi theo cách khác nhé.';
       const answer = addMessage(responseText, 'assistant', data.products);
       appendProducts(answer.wrapper, data.products);
       history.push({ role: 'user', text: message }, { role: 'model', text: responseText });
       if (history.length > 8) history.splice(0, history.length - 8);
       saveState();
    } catch (error) {
      pending.wrapper.remove();
      addMessage('Mất kết nối tới máy chủ. Bro kiểm tra mạng rồi thử lại nhé.', 'assistant');
    } finally {
      input.disabled = false;
      sendButton.disabled = false;
      input.focus();
    }
  };

  launcher.addEventListener('click', () => setOpen(panel.hidden));
  closeButton.addEventListener('click', () => setOpen(false));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(input.value);
  });
  widget.querySelectorAll('[data-prompt]').forEach((button) => {
    button.addEventListener('click', () => sendMessage(button.dataset.prompt || ''));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) setOpen(false);
  });
})();
