import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
const root = resolve('dist')
const port = Number(process.env.PORT || 4178)
const mime = {
  '.txt': 'text/plain',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
}
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!path.startsWith(root + sep) || !mime[extname(path)]) throw Error('Missing')
    const data = await readFile(path)
    res.writeHead(200, {
      'Content-Type': mime[extname(path)],
      'Cache-Control': 'no-cache',
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
server.listen(port, '127.0.0.1', () => console.log('BREAKTIDE  http://127.0.0.1:' + port))
