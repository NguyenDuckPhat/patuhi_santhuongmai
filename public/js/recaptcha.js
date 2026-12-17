(() => {
  let widgetId;
  let enabled = true;
  let ready = false;
  const container = document.getElementById('recaptcha-widget');
  const status = document.getElementById('recaptcha-status');
  const button = document.querySelector('form button[type="submit"]');

  function showStatus(message) {
    status.textContent = message;
    status.classList.toggle('d-none', !message);
  }

  window.PatuhiRecaptcha = {
    getToken() {
      if (!ready) throw new Error('Chưa thể tải xác minh reCAPTCHA. Vui lòng tải lại trang.');
      if (!enabled) return '';
      const token = window.grecaptcha.getResponse(widgetId);
      if (!token) throw new Error('Vui lòng xác nhận bạn không phải người máy.');
      return token;
    },
    reset() {
      if (widgetId !== undefined && window.grecaptcha) window.grecaptcha.reset(widgetId);
    }
  };

  button.disabled = true;
  showStatus('Đang tải xác minh...');

  async function init() {
    try {
      const response = await fetch('/api/auth/recaptcha-config', { cache: 'no-store' });
      if (!response.ok) throw new Error('Không thể tải cấu hình xác minh. Vui lòng tải lại trang.');
      const { data } = await response.json();
      enabled = data.enabled;
      if (!enabled) {
        ready = true;
        button.disabled = false;
        showStatus('');
        return;
      }
      if (!data.configured) throw new Error('Xác minh reCAPTCHA chưa sẵn sàng. Vui lòng liên hệ quản trị viên.');

      window.onPatuhiRecaptchaLoad = () => {
        try {
          widgetId = window.grecaptcha.render(container, {
            sitekey: data.siteKey,
            size: 'compact',
            callback: () => showStatus(''),
            'expired-callback': () => showStatus('Xác minh đã hết hạn. Vui lòng xác minh lại.'),
            'error-callback': () => showStatus('Không thể tải reCAPTCHA. Kiểm tra kết nối và thử lại.')
          });
          ready = true;
          button.disabled = false;
          showStatus('');
        } catch (error) {
          showStatus('Không thể tải reCAPTCHA. Vui lòng tải lại trang.');
        }
      };
      const script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js?onload=onPatuhiRecaptchaLoad&render=explicit&hl=vi';
      script.async = true;
      script.defer = true;
      script.onerror = () => showStatus('Không thể tải reCAPTCHA. Kiểm tra kết nối và tải lại trang.');
      document.head.appendChild(script);
    } catch (error) {
      showStatus(error.message);
    }
  }

  init();
})();
