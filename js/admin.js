'use strict';
const el = id => document.getElementById(id);
let config, token;
const message = text => { el('status').textContent = text; };
const fmt = n => (n || 0).toLocaleString('ru-RU');
const percent = (n,d) => d ? Math.round(100*n/d) + '%' : '—';
const dateLabel = date => date.slice(5).split('-').reverse().join('.');

function card(project, data, days) {
  const game = project === 'game';
  const rows = new Map(data.rows.filter(r => r.project === project).map(r => [r.day,r]));
  const r = rows.get(null) || {};
  const userLabel = game ? 'Игроки' : 'Сделали расчёт';
  const metrics = [
    ['Посетители',fmt(r.visitors)], [userLabel,fmt(r.users)],
    ['Просмотры',fmt(r.views)], [game?'Начато партий':'Расчёты',fmt(r.actions)],
    ...(game ? [['Завершено',fmt(r.finishes)],['Доходят до конца',percent(r.finishes,r.actions)],
      ['Победы',fmt(r.wins)],['Доля побед',percent(r.wins,r.finishes)]]
      : [['Повторные расчёты',fmt(r.actions-r.users)],['Нажатия «Поделиться»',fmt(r.shares)]]),
    ['Конверсия',percent(r.users,r.visitors)]
  ];
  const series = Array.from({length:days},(_,i) => {
    const day = new Date(Date.parse(data.today)-(days-1-i)*86400000).toISOString().slice(0,10);
    return rows.get(day) || {day,visitors:0,users:0,actions:0};
  });
  const max = Math.max(1,...series.map(d => d.visitors));
  return `<section><h2>${game?'Обмани Сербского':'Калькулятор ликвидности'}</h2>
    <dl>${metrics.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p>Посетители · <b style="color:var(--accent)">${userLabel}</b></p>
    <div class="chart">${series.map(d=>`<i title="${dateLabel(d.day)} · ${d.users} из ${d.visitors}"
      style="height:${100*d.visitors/max}%;--active:${100*d.users/(d.visitors||1)}%"></i>`).join('')}</div>
    <footer>${dateLabel(series[0].day)}<span>Сегодня</span></footer>
    <details><summary>По дням</summary><table><thead><tr><th>Дата</th><th>Браузеры</th><th>${game?'Игроки':'Считали'}</th><th>${game?'Партии':'Расчёты'}</th></tr></thead>
    <tbody>${series.reverse().map(d=>`<tr><td>${dateLabel(d.day)}</td><td>${fmt(d.visitors)}</td><td>${fmt(d.users)}</td><td>${fmt(d.actions)}</td></tr>`).join('')}</tbody></table></details></section>`;
}

async function post(path, body, access) {
  const headers = {apikey:config.key,'Content-Type':'application/json'};
  if (access) headers.Authorization = 'Bearer ' + access;
  const res = await fetch(config.url + path,{method:'POST',headers,body:JSON.stringify(body),
    redirect:'error',cache:'no-store'});
  if (!res.ok) throw res.status;
  return res.status === 204 ? null : res.json();
}

function logout() {
  if (token) post('/auth/v1/logout?scope=local',{},token).catch(()=>{});
  token = null;
  el('cards').replaceChildren();
  el('dashboard').hidden = true;
  el('login').hidden = false;
  message('');
}

async function refresh() {
  const access = token, days = Number(el('days').value);
  el('days').disabled = el('refresh').disabled = true;
  message('Загрузка…');
  el('cards').replaceChildren();
  try {
    const data = await post('/rest/v1/rpc/read_stats',{days},access);
    if (access !== token) return;
    el('cards').innerHTML = ['game','calc'].map(p=>card(p,data,days)).join('');
    message(data.rows.length ? '' : 'За этот период событий нет.');
  } catch (status) {
    if (access !== token) return;
    if (status === 401 || status === 403) {
      logout();
      message(status === 403 ? 'У этой учётной записи нет доступа.' : 'Сессия истекла. Войдите снова.');
    } else message('Не удалось получить статистику. Проверьте соединение и настройку базы.');
  } finally {
    el('days').disabled = el('refresh').disabled = false;
  }
}

el('login').onsubmit = async event => {
  event.preventDefault();
  const button = el('login').querySelector('button');
  button.disabled = true;
  message('Вход…');
  try {
    const auth = await post('/auth/v1/token?grant_type=password',
      {email:el('email').value.trim(),password:el('password').value});
    token = auth.access_token;
    el('login').hidden = true;
    el('dashboard').hidden = false;
    await refresh();
  } catch { message('Не удалось войти. Проверьте почту, пароль и подключение.'); }
  finally { el('password').value = ''; button.disabled = false; }
};
el('days').onchange = el('refresh').onclick = refresh;
el('logout').onclick = logout;
window.addEventListener('pagehide',()=>{ if (token) logout(); });
fetch('./stats.json',{cache:'no-store'}).then(r=>r.json()).then(cfg=>{
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cfg.url) || !cfg.key?.startsWith('sb_publishable_')) throw Error();
  config = cfg;
  logout();
}).catch(()=>message('Статистика ещё не подключена. Проверьте адрес Supabase и публичный ключ в stats.json.'));
