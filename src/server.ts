import * as http from 'http';
import * as url from 'url';
import { CONFIG } from './config';
import { handleDashboard } from './handlers/dashboard';
import { handlePatients } from './handlers/patients';
import { handleSettings } from './handlers/settings';
import { handleSSE } from './sse/events';
import { getSessionFromCookie, createSession, destroySession } from './auth/middleware';
import { apiRequest } from './utils/api';

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url || '', true);
  const pathname = parsed.pathname || '/';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  try {
    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy', service: 'medicore-frontend' }));
    } else if (pathname === '/login' && req.method === 'GET') {
      serveLoginPage(res);
    } else if (pathname === '/login' && req.method === 'POST') {
      await handleLogin(req, res);
    } else if (pathname === '/logout') {
      destroySession(req, res);
      res.writeHead(302, { Location: '/login' });
      res.end();
    } else if (pathname === '/' || pathname === '/dashboard') {
      await handleDashboard(req, res);
    } else if (pathname.startsWith('/patients')) {
      await handlePatients(req, res);
    } else if (pathname === '/settings') {
      await handleSettings(req, res);
    } else if (pathname === '/events') {
      handleSSE(req, res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>404 - Not Found</h1>');
    }
  } catch (err) {
    console.error('Request error:', err);
    res.writeHead(500, { 'Content-Type': 'text/html' });
    res.end('<h1>Internal Server Error</h1>');
  }
});

function serveLoginPage(res: http.ServerResponse): void {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Login - MediCore</title>
<style>
  body { font-family: -apple-system, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
  .login-card { background: white; border-radius: 16px; padding: 40px; width: 380px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
  h1 { text-align: center; color: #2c3e50; margin-bottom: 30px; }
  .form-group { margin-bottom: 20px; }
  label { display: block; margin-bottom: 6px; color: #555; font-weight: 600; }
  input { width: 100%; padding: 12px; border: 1px solid #ddd; border-radius: 8px; font-size: 15px; box-sizing: border-box; }
  button { width: 100%; padding: 12px; background: #3498db; color: white; border: none; border-radius: 8px; font-size: 16px; cursor: pointer; }
  .error { color: #e74c3c; text-align: center; margin-top: 15px; display: none; }
</style></head>
<body>
  <div class="login-card">
    <h1>MediCore</h1>
    <form id="loginForm">
      <div class="form-group"><label>Username</label><input name="username" required></div>
      <div class="form-group"><label>Password</label><input name="password" type="password" required></div>
      <button type="submit">Sign In</button>
      <div class="error" id="error">Invalid credentials</div>
    </form>
  </div>
  <script>
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const res = await fetch('/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ username: form.username.value, password: form.password.value })
      });
      if (res.ok) { window.location = '/dashboard'; }
      else { document.getElementById('error').style.display = 'block'; }
    });
  </script>
</body></html>`);
}

async function handleLogin(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const { username, password } = JSON.parse(Buffer.concat(chunks).toString());

  try {
    const apiRes = await apiRequest('POST', '/api/auth/login', { username, password });
    if (apiRes.status === 200) {
      const data = apiRes.data as Record<string, unknown>;
      createSession(res, data.token as string, {
        user_id: data.user_id as number,
        username: data.username as string,
        role: data.role as string,
        full_name: data.full_name as string,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } else {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid credentials' }));
    }
  } catch {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Authentication service unavailable' }));
  }
}

server.listen(CONFIG.PORT, CONFIG.HOST, () => {
  console.log(`MediCore Frontend running on ${CONFIG.HOST}:${CONFIG.PORT}`);
});
