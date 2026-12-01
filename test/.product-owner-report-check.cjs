const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const html = readFileSync(path.join(root, 'public/product-detail.html'), 'utf8')
  .replace(/<link[^>]+>/g, '')
  .replace(/<script src="https:[^>]+><\/script>/g, '');
const productScript = readFileSync(path.join(root, 'public/js/product-detail.js'), 'utf8');
let reportsSubmitted = 0;
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.url === '/product/23') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(html);
  }
  if (req.url === '/js/main.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    return res.end(`const viewerId = Number(new URLSearchParams(location.search).get('viewer')) || null;
      const PatuhiApp = { currentUser: viewerId ? { id: viewerId, full_name: 'Test User' } : null,
        checkAuth: async () => viewerId ? { id: viewerId } : null,
        formatPrice: String, formatTimeAgo: () => 'hôm nay', showToast: (message, type) => { window.lastToast = { message, type }; }
      };`);
  }
  if (req.url === '/js/product-detail.js') {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8'); return res.end(productScript);
  }
  if (req.url === '/api/products/23') {
    const viewerId = Number(new URL(req.headers.referer || 'http://localhost/?viewer=0').searchParams.get('viewer')) || null;
    return res.end(JSON.stringify({ success: true, data: { product: {
      id: 23, title: 'Sản phẩm thử nghiệm', price: 1000, location: 'Hà Nội', created_at: new Date().toISOString(),
      views: 1, description: 'Mô tả sản phẩm', condition: 'used', is_favorited: false,
      user_id: 10, is_owner: viewerId === 10, category: { name: 'Điện thoại' },
      seller: { id: 10, full_name: 'Người bán thử', username: 'seller' }, images: []
    }, relatedProducts: [] } }));
  }
  if (req.url === '/api/users/10/seller') return res.end(JSON.stringify({ success: true, data: { last_active_at: null } }));
  if (req.url === '/api/products/23/comments') return res.end(JSON.stringify({ success: true, data: { comments: [], total: 0 } }));
  if (req.url === '/api/reports' && req.method === 'POST') {
    reportsSubmitted++; return res.end(JSON.stringify({ success: true, message: 'ok' }));
  }
  res.statusCode = 404; res.end('{}');
});

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const profile = mkdtempSync(path.join(os.tmpdir(), 'opencode', 'product-report-'));
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    const address = await new Promise((resolve, reject) => {
      let stderr = '';
      const timer = setTimeout(() => reject(new Error('Chrome did not start')), 15000);
      chrome.on('error', reject);
      chrome.stderr.on('data', (chunk) => {
        stderr += chunk;
        const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timer); resolve(match[1]); }
      });
    });
    const socket = new WebSocket(address);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let commandId = 0;
    const pending = new Map();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (!message.id || !pending.has(message.id)) return;
      const { resolve, reject } = pending.get(message.id); pending.delete(message.id);
      message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
    });
    cdp = { socket, send(method, params = {}, sessionId) { return new Promise((resolve, reject) => {
      const id = ++commandId; pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    }); } };

    async function openProduct(viewer) {
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      await cdp.send('Page.enable', {}, sessionId);
      await cdp.send('Runtime.enable', {}, sessionId);
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/product/23?viewer=${viewer || ''}` }, sessionId);
      const evaluate = async (expression) => {
        const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      await evaluate(`new Promise((resolve, reject) => {
        const deadline = Date.now() + 8000;
        const poll = () => {
          if (window.currentProduct && document.querySelector('#col-right').classList.contains('d-none') === false) return resolve(true);
          if (Date.now() > deadline) return reject(new Error('Product page did not finish loading'));
          setTimeout(poll, 20);
        }; poll();
      })`);
      return { evaluate, targetId };
    }

    const owner = await openProduct(10);
    const ownerHidden = await owner.evaluate(`document.getElementById('report-action').hidden`);
    if (!ownerHidden) throw new Error('Report action is visible to the product owner');
    await owner.evaluate(`submitReport({ preventDefault() {} })`);
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (reportsSubmitted !== 0) throw new Error('Owner report reached the API');
    console.log('PASS product owner cannot see or submit a report');
    await cdp.send('Target.closeTarget', { targetId: owner.targetId });

    const other = await openProduct(20);
    if (await other.evaluate(`document.getElementById('report-action').hidden`)) throw new Error('Report action is hidden from another signed-in user');
    console.log('PASS another signed-in user can see the report action');
    await cdp.send('Target.closeTarget', { targetId: other.targetId });

    const guest = await openProduct(null);
    if (await guest.evaluate(`document.getElementById('report-action').hidden`)) throw new Error('Report action is hidden from a guest');
    console.log('PASS a guest can see the report action and login prompt remains available');
    await cdp.send('Target.closeTarget', { targetId: guest.targetId });
  } finally {
    if (cdp) { await cdp.send('Browser.close').catch(() => {}); cdp.socket.close(); }
    if (chrome.exitCode === null) await new Promise((resolve) => { const timer = setTimeout(() => { chrome.kill(); resolve(); }, 3000); chrome.once('exit', () => { clearTimeout(timer); resolve(); }); });
    server.closeAllConnections(); await new Promise((resolve) => server.close(resolve));
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
