(() => {
  const project = document.currentScript.dataset.project;
  const config = location.hostname === 'gcodegspot.github.io'
    ? '/dating-calculator-2.0/stats.json' : './stats.json';
  const id = () => crypto.randomUUID();
  if (!globalThis.crypto?.randomUUID || !globalThis.fetch) return;
  let visitor = id();
  try {
    const key = 'stats.v1.' + project;
    visitor = localStorage.getItem(key) || visitor;
    localStorage.setItem(key, visitor);
  } catch { /* Storage disabled: count this page only. */ }
  const ready = fetch(config, {cache:'no-cache', referrerPolicy:'no-referrer'})
    .then(r => r.json()).catch(() => null);
  let run;
  window.trackStat = async event => {
    if (event === 'start') run = id();
    const body = JSON.stringify({site:project, action:event, visitor, run_id:run || null});
    try {
      const cfg = await ready;
      if (!cfg?.url || !cfg.key) return;
      await fetch(cfg.url + '/rest/v1/rpc/log_stat', {
        method:'POST', headers:{apikey:cfg.key,'Content-Type':'application/json'},
        body, keepalive:true, referrerPolicy:'no-referrer', credentials:'omit'
      });
    } catch { /* Analytics must never interrupt the app. */ }
  };
  window.trackStat('view');
})();
