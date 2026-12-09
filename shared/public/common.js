// Helpers used by every page
const $ = (id) => document.getElementById(id);
// Makes user text safe to show inside HTML
const safe = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.token },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) { alert(data.error); throw new Error(data.error); }
  return data;
}

async function auth(type) {
  const data = await api('/api/' + type, 'POST', { email: $('email').value, password: $('password').value });
  sessionStorage.token = data.token;
  sessionStorage.isAdmin = data.isAdmin;
  load();
}
