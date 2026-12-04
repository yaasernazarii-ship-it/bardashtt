const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const sandbox = fs.mkdtempSync(path.join(__dirname, '.uploads-'))
const previousCwd = process.cwd()
process.chdir(sandbox)
const originalLoad = Module._load
Module._load = function(name, parent, main) {
  return originalLoad.call(this, name, parent, main)
}
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename)
const { GET } = require('../src/app/uploads/[...path]/route.ts')

after(() => { Module._load = originalLoad; process.chdir(previousCwd); fs.rmSync(sandbox, { recursive: true, force: true }) })

test('uploaded media route serves files and blocks traversal', async () => {
  fs.mkdirSync(path.join(sandbox, 'public/uploads'), { recursive: true })
  fs.writeFileSync(path.join(sandbox, 'public/uploads', 'menu.jpg'), Buffer.from([1, 2, 3]))
  fs.writeFileSync(path.join(sandbox, 'public', 'outside.txt'), 'private')

  const response = await GET(new Request('http://test/uploads/menu.jpg'), { params: { path: ['menu.jpg'] } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/jpeg')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from([1, 2, 3]))

  assert.equal((await GET(new Request('http://test/uploads/missing.jpg'), { params: { path: ['missing.jpg'] } })).status, 404)
  assert.equal((await GET(new Request('http://test/uploads/../outside.txt'), { params: { path: ['..', 'outside.txt'] } })).status, 404)
})
