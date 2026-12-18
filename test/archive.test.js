import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

// Load the shipped factory, without mounting a UI or connecting to a profile.
let registration
runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(value) { registration = value } } },
})
const { archivedRows, groupRows, dayLabel, createRestore } = registration.factory(id => {
  assert.equal(id, 'react')
  return {}
})

test('only archived, visible members of the selected workspace, newest first', () => {
  const byId = { a: { title: 'A', updatedAt: 1 }, b: { displayTitle: 'B', updatedAt: 2 },
    c: { origin: 'side' }, d: { origin: 'subagent' }, e: { blank: true }, f: {}, g: {} }
  const rows = archivedRows({ sessionIds: [...'abcdefx'] }, [...'abcdexg'], byId, 'untitled')
  assert.deepEqual(Array.from(rows, r => r.title), ['B', 'A'])
  assert.equal(archivedRows(undefined, ['a'], byId, 'untitled').length, 0)
})

const today = new Date(2026, 0, 1).getTime()
const yesterday = new Date(2025, 11, 31).getTime()
const rows = Array.from({ length: 51 }, (_, id) => ({
  id, title: `Test ${id}`, time: id < 24 ? today + 23 - id : today - id,
}))
test('batches retain the prefix and do not split a day or count partial groups', () => {
  const first = groupRows(rows, '')
  assert.equal(first.total, 51)
  assert.equal(first.more, true)
  assert.equal(first.groups.length, 1)
  assert.equal(first.groups[0].count, 24)
  assert.equal(first.groups[0].items.length, 20)
  const second = groupRows(rows, '', 40)
  assert.deepEqual(Array.from(second.groups, x => [x.day, x.count, x.items.length]), [[today, 24, 24], [yesterday, 27, 16]])
  const last = groupRows(rows, '', 60)
  assert.equal(last.more, false)
  assert.deepEqual(Array.from(last.groups.flatMap(g => g.items)), rows)
  assert.equal(groupRows(rows.slice(0, 20), '').more, false)
})

test('search includes unloaded rows and counts only matching sessions', () => {
  const matches = groupRows(rows, ' TEST 5 ')
  assert.equal(matches.total, 2)
  assert.deepEqual(Array.from(matches.groups, g => [g.count, g.items[0].id]), [[1, 5], [1, 50]])
  assert.equal(groupRows(rows, 'missing').groups.length, 0)
})

test('local date boundaries, yesterday at New Year, earlier years and unknown dates', () => {
  const t = key => key
  assert.equal(dayLabel(today, today, 'zh', t), 'today')
  assert.equal(dayLabel(yesterday, today, 'zh', t), 'yesterday')
  assert.match(dayLabel(new Date(2025, 11, 30).getTime(), today, 'zh', t), /2025.*星期二/)
  assert.doesNotMatch(dayLabel(today, new Date(2026, 0, 5).getTime(), 'zh', t), /2026/)
  assert.equal(dayLabel(groupRows([{ title: 'x' }], '').groups[0].day, today, 'zh', t), 'unknown')
})

test('restore fills the visible batch and removes empty groups', () => {
  const result = groupRows(rows.filter(r => r.id !== 11), '', 40)
  assert.equal(result.groups[0].count, 23)
  assert.equal(result.groups.at(-1).items.at(-1).id, 40)
  assert.equal(groupRows(rows.slice(24), '', 40).groups.length, 1)
})

function fixture() {
  const state = { items: [{ workspaceId: 'w', sessionIds: ['a', 'b'] }], archivedSessionIds: ['a', 'other'] }
  const calls = []
  const ctx = {
    workspaces: { list: { getSnapshot: () => state } },
    remoteAccess: { source(kind, id, action) {
      assert.deepEqual([kind, id, action], ['session', 'a', 'workspace/unarchiveSession'])
      return { getSnapshot: () => ctx.allowed }
    } },
    allowed: true,
    uiWorkspace: { async unarchiveSession(id) { calls.push(id); if (ctx.fail) throw Error('offline') } },
  }
  const store = createRestore(ctx)
  const restore = async (workspaceId, id) => (await store.run(workspaceId, { id }))?.key
  return { ctx, calls, restore, store }
}

test('no mutation for missing, moved, active or unauthorized sessions', async () => {
  const { ctx, calls, restore } = fixture()
  for (const args of [['other', 'a'], ['w', 'other'], ['w', 'b']]) assert.equal(await restore(...args), 'changed')
  ctx.allowed = false
  assert.equal(await restore('w', 'a'), 'denied')
  assert.equal(calls.length, 0)
})

test('one native call per pending restore; retry after rejection', async () => {
  const { ctx, calls, restore, store } = fixture()
  ctx.fail = true
  assert.equal(await restore('w', 'a'), 'failed')
  ctx.fail = false
  const first = restore('w', 'a')
  assert.equal(store.getSnapshot().id, 'a')
  assert.deepEqual(await Promise.all([first, restore('w', 'a')]), ['done', undefined])
  assert.equal(store.getSnapshot(), null)
  assert.deepEqual(calls, ['a', 'a'])
})
