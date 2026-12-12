import { createServer } from 'node:http'

const host = '127.0.0.1'
const port = 3001

const server = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ status: 'ok' }))
    return
  }

  response.writeHead(404)
  response.end()
})

server.listen(port, host, () => {
  console.log(`Server listening at http://${host}:${port}`)
})
