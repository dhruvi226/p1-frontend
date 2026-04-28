import * as http from 'http';
import { requireAuth, getSessionFromCookie } from '../auth/middleware';
import { apiRequest } from '../utils/api';
import { escapeHtml } from '../utils/template';

interface UserSettings {
  theme: string;
  notifications: { email: boolean; sms: boolean; push: boolean };
  display: { timezone: string; dateFormat: string; itemsPerPage: number };
  [key: string]: unknown;
}

const userSettings: Map<number, UserSettings> = new Map();

const defaultSettings: UserSettings = {
  theme: 'light',
  notifications: { email: true, sms: false, push: true },
  display: { timezone: 'UTC', dateFormat: 'YYYY-MM-DD', itemsPerPage: 20 },
};

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!target[key] || typeof target[key] !== 'object') {
        target[key] = {};
      }
      deepMerge(target[key] as Record<string, unknown>, val as Record<string, unknown>);
    } else {
      target[key] = val;
    }
  }
  return target;
}

export async function handleSettings(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const session = requireAuth(req, res);
  if (!session) return;

  if (req.method === 'GET') {
    const settings = userSettings.get(session.userId) || { ...defaultSettings };
    const html = buildSettingsHtml(session, settings);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else if (req.method === 'POST') {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString());

    const current = userSettings.get(session.userId) || { ...defaultSettings };
    const merged = deepMerge(current, body) as UserSettings;
    userSettings.set(session.userId, merged);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Settings updated', settings: merged }));
  }
}

function buildSettingsHtml(session: { fullName: string; role: string }, settings: UserSettings): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Settings - MediCore</title>
<style>
  body { font-family: -apple-system, sans-serif; background: #f0f2f5; margin: 0; }
  .navbar { background: #2c3e50; color: white; padding: 15px 30px; }
  .navbar a { color: white; text-decoration: none; margin-left: 15px; }
  .container { max-width: 700px; margin: 30px auto; padding: 0 20px; }
  .card { background: white; border-radius: 12px; padding: 25px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
  .form-group { margin-bottom: 18px; }
  label { display: block; font-weight: 600; margin-bottom: 6px; color: #555; }
  select, input[type=number] { padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; width: 100%; }
  .checkbox-group label { font-weight: normal; display: flex; align-items: center; gap: 8px; }
  button { padding: 10px 30px; background: #3498db; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 15px; }
</style></head>
<body>
  <nav class="navbar"><span>MediCore</span><a href="/dashboard">Dashboard</a><a href="/settings">Settings</a></nav>
  <div class="container">
    <h1 style="color:#2c3e50;margin-bottom:20px;">Settings</h1>
    <div class="card">
      <form id="settingsForm">
        <div class="form-group">
          <label>Theme</label>
          <select name="theme"><option ${settings.theme === 'light' ? 'selected' : ''}>light</option><option ${settings.theme === 'dark' ? 'selected' : ''}>dark</option></select>
        </div>
        <div class="form-group">
          <label>Timezone</label>
          <select name="timezone">
            <option ${settings.display.timezone === 'UTC' ? 'selected' : ''}>UTC</option>
            <option ${settings.display.timezone === 'US/Eastern' ? 'selected' : ''}>US/Eastern</option>
            <option ${settings.display.timezone === 'US/Pacific' ? 'selected' : ''}>US/Pacific</option>
            <option ${settings.display.timezone === 'Asia/Kolkata' ? 'selected' : ''}>Asia/Kolkata</option>
          </select>
        </div>
        <div class="form-group">
          <label>Items per page</label>
          <input type="number" name="itemsPerPage" value="${settings.display.itemsPerPage}" min="5" max="100">
        </div>
        <div class="form-group">
          <label>Notifications</label>
          <div class="checkbox-group">
            <label><input type="checkbox" name="emailNotif" ${settings.notifications.email ? 'checked' : ''}> Email</label>
            <label><input type="checkbox" name="smsNotif" ${settings.notifications.sms ? 'checked' : ''}> SMS</label>
            <label><input type="checkbox" name="pushNotif" ${settings.notifications.push ? 'checked' : ''}> Push</label>
          </div>
        </div>
        <button type="submit">Save Settings</button>
      </form>
    </div>
  </div>
  <script>
    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const payload = {
        theme: form.theme.value,
        display: { timezone: form.timezone.value, itemsPerPage: parseInt(form.itemsPerPage.value) },
        notifications: { email: form.emailNotif.checked, sms: form.smsNotif.checked, push: form.pushNotif.checked }
      };
      const res = await fetch('/settings', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
      if (res.ok) alert('Settings saved!');
    });
  </script>
</body></html>`;
}
