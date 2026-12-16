// Local preview of both Pages sites using the same Supabase configuration.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const root = path.resolve(__dirname, '..');
const game = path.resolve(root, '../serbsky game');
const types = {html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml'};
http.createServer(async (req,res) => {
  const route = req.url.split('?')[0];
  const isGame = route.startsWith('/game/');
  const file = route === '/' ? 'admin.html' : route === '/game/' ? 'index.html' :
    route.slice(isGame ? 6 : 1);
  if (!/^(index\.html|stats\.json|admin\.html|style\.css|favicon\.svg|css\/style\.css|js\/[a-zA-Z0-9_-]+\.js)$/.test(file)) {
    return res.writeHead(404).end();
  }
  try {
    const data = await fs.readFile(path.join(isGame && file !== 'stats.json' ? game : root,file));
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store'});
    res.end(data);
  } catch { res.writeHead(404).end(); }
}).listen(8765,'127.0.0.1',()=>console.log('http://127.0.0.1:8765/'));
