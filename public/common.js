// Helpers used by every page
const $ = (id) => document.getElementById(id);
// Makes user text safe to show inside HTML
const safe = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function api(url, method = 'GET', body) {
  const headers = { 'Content-Type': 'application/json' };
  if (sessionStorage.token) headers.Authorization = 'Bearer ' + sessionStorage.token;
  const res = await fetch(url, {
    method,
    headers,
    body: body && JSON.stringify(body)
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || res.statusText };
  }
  if (!res.ok) {
    const msg = data.error || `Request failed (${res.status})`;
    alert(msg);
    throw new Error(msg);
  }
  return data;
}

async function auth(type) {
  const data = await api('/api/' + type, 'POST', { email: $('email').value, password: $('password').value });
  sessionStorage.token = data.token;
  sessionStorage.isAdmin = data.isAdmin;
  load();
}
