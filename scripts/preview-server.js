// שרת סטטי לתצוגה מקדימה של הממשק בדפדפן בזמן פיתוח בלבד
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'renderer');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

const PORT = Number(process.env.PORT) || 4173;

http.createServer((req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const file = path.join(ROOT, path.normalize(urlPath));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end('not found');
  }
  res.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`preview on http://localhost:${PORT}`));
