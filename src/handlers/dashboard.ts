import * as http from 'http';
import { requireAuth } from '../auth/middleware';
import { apiRequest } from '../utils/api';

export async function handleDashboard(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const session = requireAuth(req, res);
  if (!session) return;

  try {
    const [appointmentsRes, statsRes] = await Promise.all([
      apiRequest('GET', '/api/appointments?status=scheduled', undefined, session.token),
      session.role === 'admin'
        ? apiRequest('GET', '/api/admin/stats', undefined, session.token)
        : Promise.resolve({ status: 200, data: {}, headers: {} }),
    ]);

    const appointments = (appointmentsRes.data as Record<string, unknown>)?.appointments || [];
    const stats = statsRes.data || {};

    const html = buildDashboardHtml(session, appointments as Record<string, unknown>[], stats as Record<string, unknown>);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/html' });
    res.end('<h1>Error loading dashboard</h1>');
  }
}

function buildDashboardHtml(
  session: { fullName: string; role: string },
  appointments: Record<string, unknown>[],
  stats: Record<string, unknown>
): string {
  const escName = session.fullName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const apptRows = appointments.slice(0, 10).map(a =>
    `<tr>
      <td>${String(a.patient_name || '').replace(/</g, '&lt;')}</td>
      <td>${String(a.scheduled_at || '')}</td>
      <td>${String(a.duration_minutes || 30)} min</td>
      <td><span class="badge">${String(a.status || '')}</span></td>
    </tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>MediCore Dashboard</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f0f2f5; }
  .navbar { background: #2c3e50; color: white; padding: 15px 30px; display: flex; justify-content: space-between; align-items: center; }
  .navbar h1 { font-size: 20px; }
  .container { max-width: 1200px; margin: 30px auto; padding: 0 20px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 30px; }
  .card { background: white; border-radius: 12px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
  .card h3 { color: #888; font-size: 13px; text-transform: uppercase; margin-bottom: 8px; }
  .card .value { font-size: 28px; font-weight: 700; color: #2c3e50; }
  table { width: 100%; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
  th { background: #3498db; color: white; padding: 12px 16px; text-align: left; }
  td { padding: 10px 16px; border-bottom: 1px solid #f0f0f0; }
  .badge { background: #e8f5e9; color: #2e7d32; padding: 4px 10px; border-radius: 12px; font-size: 12px; }
  .nav-links a { color: white; text-decoration: none; margin-left: 20px; }
</style></head>
<body>
  <nav class="navbar">
    <h1>MediCore</h1>
    <div class="nav-links">
      <span>Welcome, ${escName} (${session.role})</span>
      <a href="/patients">Patients</a>
      <a href="/appointments">Appointments</a>
      <a href="/logout">Logout</a>
    </div>
  </nav>
  <div class="container">
    ${session.role === 'admin' ? `
    <div class="cards">
      <div class="card"><h3>Total Patients</h3><div class="value">${stats.total_patients ?? '-'}</div></div>
      <div class="card"><h3>Active Doctors</h3><div class="value">${stats.total_doctors ?? '-'}</div></div>
      <div class="card"><h3>Today's Appointments</h3><div class="value">${stats.appointments_today ?? '-'}</div></div>
      <div class="card"><h3>Pending Lab Reports</h3><div class="value">${stats.pending_lab_reports ?? '-'}</div></div>
    </div>` : ''}
    <h2 style="margin-bottom:15px;color:#2c3e50;">Upcoming Appointments</h2>
    <table>
      <tr><th>Patient</th><th>Scheduled</th><th>Duration</th><th>Status</th></tr>
      ${apptRows || '<tr><td colspan="4" style="text-align:center;padding:30px;">No upcoming appointments</td></tr>'}
    </table>
  </div>
</body></html>`;
}
