import * as http from 'http';
import * as url from 'url';
import { requireAuth } from '../auth/middleware';
import { apiRequest } from '../utils/api';
import { escapeHtml } from '../utils/template';

export async function handlePatients(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const session = requireAuth(req, res);
  if (!session) return;

  const parsed = url.parse(req.url || '', true);
  const pathParts = (parsed.pathname || '').split('/').filter(Boolean);

  if (pathParts.length >= 2 && pathParts[1] !== 'search') {
    await showPatientDetail(res, pathParts[1], session.token);
  } else if (parsed.query.q) {
    await searchPatients(res, String(parsed.query.q), session.token);
  } else {
    await listPatients(res, session);
  }
}

async function listPatients(res: http.ServerResponse, session: { token: string; role: string; fullName: string }): Promise<void> {
  try {
    const apiRes = await apiRequest('GET', '/api/patients', undefined, session.token);
    const patients = ((apiRes.data as Record<string, unknown>)?.patients || []) as Record<string, unknown>[];

    const rows = patients.map(p =>
      `<tr>
        <td><a href="/patients/${escapeHtml(String(p.id))}">${escapeHtml(String(p.full_name))}</a></td>
        <td>${escapeHtml(String(p.patient_number || ''))}</td>
        <td>${escapeHtml(String(p.date_of_birth || ''))}</td>
        <td>${escapeHtml(String(p.gender || ''))}</td>
        <td>${escapeHtml(String(p.phone || ''))}</td>
      </tr>`
    ).join('');

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(patientListHtml(rows, session.fullName));
  } catch {
    res.writeHead(500);
    res.end('Error loading patients');
  }
}

async function searchPatients(res: http.ServerResponse, query: string, token: string): Promise<void> {
  try {
    const apiRes = await apiRequest('GET', `/api/patients/search?q=${encodeURIComponent(query)}`, undefined, token);
    const patients = ((apiRes.data as Record<string, unknown>)?.patients || []) as Record<string, unknown>[];

    const rows = patients.map(p =>
      `<tr>
        <td><a href="/patients/${escapeHtml(String(p.id))}">${escapeHtml(String(p.full_name))}</a></td>
        <td>${escapeHtml(String(p.patient_number || ''))}</td>
        <td>${escapeHtml(String(p.date_of_birth || ''))}</td>
        <td>${escapeHtml(String(p.gender || ''))}</td>
        <td>${escapeHtml(String(p.phone || ''))}</td>
      </tr>`
    ).join('');

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(patientListHtml(rows, `Search: ${escapeHtml(query)}`));
  } catch {
    res.writeHead(500);
    res.end('Search error');
  }
}

async function showPatientDetail(res: http.ServerResponse, patientId: string, token: string): Promise<void> {
  try {
    const apiRes = await apiRequest('GET', `/api/patients/${encodeURIComponent(patientId)}`, undefined, token);
    if (apiRes.status !== 200) {
      res.writeHead(404);
      res.end('Patient not found');
      return;
    }

    const p = apiRes.data as Record<string, unknown>;
    const prescriptions = (p.prescriptions || []) as Record<string, unknown>[];
    const labReports = (p.lab_reports || []) as Record<string, unknown>[];

    const prescRows = prescriptions.map(rx =>
      `<tr>
        <td>${escapeHtml(String(rx.medication || ''))}</td>
        <td>${escapeHtml(String(rx.dosage || ''))}</td>
        <td>${escapeHtml(String(rx.frequency || ''))}</td>
        <td>${rx.notes || ''}</td>
      </tr>`
    ).join('');

    const labRows = labReports.map(r =>
      `<tr>
        <td>${escapeHtml(String(r.test_type || ''))}</td>
        <td>${escapeHtml(String(r.status || ''))}</td>
        <td>${escapeHtml(String(r.created_at || ''))}</td>
      </tr>`
    ).join('');

    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Patient - ${escapeHtml(String(p.full_name))}</title>
<style>
  body { font-family: -apple-system, sans-serif; background: #f0f2f5; margin: 0; }
  .navbar { background: #2c3e50; color: white; padding: 15px 30px; }
  .navbar a { color: white; text-decoration: none; margin-left: 15px; }
  .container { max-width: 900px; margin: 30px auto; padding: 0 20px; }
  .info-card { background: white; border-radius: 12px; padding: 25px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .info-grid .label { font-weight: 600; color: #666; }
  h2 { color: #2c3e50; margin: 25px 0 15px; }
  table { width: 100%; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); border-collapse: collapse; }
  th { background: #3498db; color: white; padding: 12px 16px; text-align: left; }
  td { padding: 10px 16px; border-bottom: 1px solid #f0f0f0; }
  .notes-section { background: white; border-radius: 12px; padding: 20px; margin-top: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
</style></head>
<body>
  <nav class="navbar"><span>MediCore</span><a href="/dashboard">Dashboard</a><a href="/patients">Patients</a></nav>
  <div class="container">
    <div class="info-card">
      <h1>${escapeHtml(String(p.full_name))}</h1>
      <div class="info-grid">
        <div><span class="label">Patient #:</span> ${escapeHtml(String(p.patient_number || ''))}</div>
        <div><span class="label">DOB:</span> ${escapeHtml(String(p.date_of_birth || ''))}</div>
        <div><span class="label">Gender:</span> ${escapeHtml(String(p.gender || ''))}</div>
        <div><span class="label">Blood Group:</span> ${escapeHtml(String(p.blood_group || 'N/A'))}</div>
        <div><span class="label">Phone:</span> ${escapeHtml(String(p.phone || 'N/A'))}</div>
        <div><span class="label">Email:</span> ${escapeHtml(String(p.email || 'N/A'))}</div>
      </div>
    </div>

    <h2>Prescriptions</h2>
    <table>
      <tr><th>Medication</th><th>Dosage</th><th>Frequency</th><th>Notes</th></tr>
      ${prescRows || '<tr><td colspan="4">No prescriptions</td></tr>'}
    </table>

    <h2>Lab Reports</h2>
    <table>
      <tr><th>Test</th><th>Status</th><th>Date</th></tr>
      ${labRows || '<tr><td colspan="3">No lab reports</td></tr>'}
    </table>

    <div class="notes-section">
      <h2>Patient Notes</h2>
      <div id="patient-notes"></div>
    </div>
  </div>
  <script>
    const notesData = ${JSON.stringify(String(p.address || 'No notes available.'))};
    document.getElementById('patient-notes').innerHTML = notesData;
  </script>
</body></html>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch {
    res.writeHead(500);
    res.end('Error loading patient');
  }
}

function patientListHtml(rows: string, title: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Patients - MediCore</title>
<style>
  body { font-family: -apple-system, sans-serif; background: #f0f2f5; margin: 0; }
  .navbar { background: #2c3e50; color: white; padding: 15px 30px; }
  .navbar a { color: white; text-decoration: none; margin-left: 15px; }
  .container { max-width: 1100px; margin: 30px auto; padding: 0 20px; }
  .search-bar { display: flex; gap: 10px; margin-bottom: 20px; }
  .search-bar input { flex: 1; padding: 10px 15px; border: 1px solid #ddd; border-radius: 8px; font-size: 15px; }
  .search-bar button { padding: 10px 25px; background: #3498db; color: white; border: none; border-radius: 8px; cursor: pointer; }
  table { width: 100%; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); border-collapse: collapse; }
  th { background: #3498db; color: white; padding: 12px 16px; text-align: left; }
  td { padding: 10px 16px; border-bottom: 1px solid #f0f0f0; }
  td a { color: #3498db; text-decoration: none; }
</style></head>
<body>
  <nav class="navbar"><span>MediCore</span><a href="/dashboard">Dashboard</a><a href="/patients">Patients</a></nav>
  <div class="container">
    <h1 style="color:#2c3e50;margin-bottom:20px;">${title}</h1>
    <div class="search-bar">
      <input type="text" id="search" placeholder="Search patients by name or ID...">
      <button onclick="window.location='/patients?q='+encodeURIComponent(document.getElementById('search').value)">Search</button>
    </div>
    <table>
      <tr><th>Name</th><th>Patient #</th><th>DOB</th><th>Gender</th><th>Phone</th></tr>
      ${rows || '<tr><td colspan="5" style="text-align:center;padding:30px;">No patients found</td></tr>'}
    </table>
  </div>
</body></html>`;
}
