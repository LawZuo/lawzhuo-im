import assert from 'node:assert/strict'
import path from 'node:path'
import { createServer } from 'vite'
import { createPinia } from 'pinia'

// Run with: node scripts/check-group-editing.mjs
const storage = new Map()
globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
globalThis.document = {
  visibilityState: 'visible', documentElement: { style: { setProperty() {} }, classList: { toggle() {} } }, querySelector: () => null
}
const groupId = '2115370982613516291'
const remote = { id: groupId, name: '原群名', notice: '原公告', ownerId: '1001', remarkGroupName: '我的备注', showGroupName: '我的备注' }
const calls = []
let failName = false
let failNotice = false
let deferPersonal = false
let releasePersonal
globalThis.fetch = async (url, options) => {
  const endpoint = new URL(url, 'http://localhost').pathname
  const body = JSON.parse(options.body)
  calls.push({ endpoint, ...options, json: body })
  assert.equal(options.method, 'POST')
  assert.equal(body.id, groupId)
  let data = null
  let failure = false
  if (endpoint === '/group/edit/name') {
    assert.deepEqual(Object.keys(body).sort(), ['id', 'name'])
    failure = failName
    if (!failure) remote.name = body.name
  } else if (endpoint === '/group/edit/notice') {
    assert.deepEqual(Object.keys(body).sort(), ['id', 'notice'])
    failure = failNotice
    if (!failure) remote.notice = body.notice
  } else if (endpoint === '/group/edit') {
    assert.equal(body.name, undefined)
    assert.equal(body.notice, undefined)
    Object.assign(remote, body)
    remote.showGroupName = remote.remarkGroupName || remote.name
    data = { ...remote }
  } else throw new Error(`Unexpected request ${endpoint}`)
  const payload = JSON.stringify({ code: failure ? 500 : 200, message: '保存失败', data })
  return { ok: !failure, status: failure ? 500 : 200, text: async () => {
    if (endpoint === '/group/edit' && deferPersonal) await new Promise((resolve) => { releasePersonal = resolve })
    return payload
  } }
}

const server = await createServer({
  configFile: false, envFile: false, resolve: { alias: { '@': path.resolve('src') } },
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, entries: [] },
  define: { 'import.meta.env.VITE_USE_MOCK': '"false"', 'import.meta.env.VITE_API_BASE_URL': '""' }
})
try {
  const { useAppStore } = await server.ssrLoadModule('/src/stores/app.ts')
  const store = useAppStore(createPinia())
  store.groups = [{ ...remote }]
  store.conversations = [{ id: groupId, kind: 'group', name: remote.showGroupName, unread: 3 }]
  await Promise.all([store.editGroupName(groupId, ' 新群名 '), store.editGroupNotice(groupId, '新公告')])
  assert.equal(store.groups[0].name, '新群名')
  assert.equal(store.groups[0].notice, '新公告')
  assert.equal(store.groups[0].showGroupName, '我的备注')
  assert.equal(store.conversations[0].name, '我的备注', 'Group rename must preserve the personal group display name')
  assert.equal(store.conversations[0].unread, 3)

  await store.updateGroup({ id: groupId, remarkNickName: '我的昵称', remarkGroupName: '' })
  assert.equal(store.groups[0].name, '新群名')
  assert.equal(store.groups[0].notice, '新公告')
  assert.equal(store.conversations[0].name, '新群名')
  await store.editGroupName(groupId, '另一个群名')
  assert.equal(store.conversations[0].name, '另一个群名', 'Groups without a personal remark must update the conversation title')
  assert.equal(store.groups[0].notice, '新公告')
  await store.editGroupNotice(groupId, '')
  assert.equal(store.groups[0].notice, '', 'An empty notice must be submitted so it can be cleared')
  assert.equal(store.groups[0].name, '另一个群名')

  failName = true
  await assert.rejects(store.editGroupName(groupId, '不能保存的群名'), /保存失败/)
  assert.equal(store.groups[0].name, '另一个群名', 'Failed writes must not mutate local group data')
  failNotice = true
  await assert.rejects(store.editGroupNotice(groupId, '不能保存的公告'), /保存失败/)
  assert.equal(store.groups[0].notice, '')
  const count = calls.length
  await assert.rejects(store.editGroupName(groupId, '  '))
  await assert.rejects(store.editGroupName(groupId, '名'.repeat(65)))
  await assert.rejects(store.editGroupNotice(groupId, '字'.repeat(1025)))
  assert.equal(calls.length, count, 'Invalid input should be rejected before sending requests')
  failName = false
  failNotice = false
  deferPersonal = true
  const personalSave = store.updateGroup({ id: groupId, remarkNickName: '另一个昵称', remarkGroupName: '' })
  await new Promise(setImmediate)
  await Promise.all([store.editGroupName(groupId, '并发群名'), store.editGroupNotice(groupId, '并发公告')])
  releasePersonal()
  await personalSave
  assert.equal(store.groups[0].name, '并发群名', 'A delayed personal settings response must not restore an older group name')
  assert.equal(store.groups[0].notice, '并发公告', 'A delayed personal settings response must not restore an older notice')
  assert.equal(store.conversations[0].name, '并发群名')
  console.log('PASS: separate name/notice POST requests, parallel saves, personal settings, display names, clearing notices and failure handling')
} finally {
  await server.close()
}
