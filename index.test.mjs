import assert from 'node:assert/strict'
import test from 'node:test'
import batchNote from './index.ts'

const command = 'cd . && git grep -E "word|other" file | head -40'
const single = `return await tools.bash({command: '${command}'})`
const bash = { name: 'bash', args: JSON.stringify({ command }) }

function guard() {
  const handlers = {}
  batchNote({ on(name, fn) { handlers[name] = fn } })
  const run = (code, calls) => {
    const event = { toolName: 'codemode', input: { code } }
    if (handlers.tool_call(event)?.block) return 'blocked'
    const result = handlers.tool_result({ ...event, details: { calls }, content: [] })
    return result?.content[0]?.text ? 'note' : 'ok'
  }
  assert.equal(run(single, [bash]), 'ok')
  assert.equal(run(single, [bash]), 'ok')
  return { run, reset: handlers.before_agent_start }
}

test('note the third read and refuse the fourth until a batch or a new prompt', () => {
  const { run, reset } = guard()
  assert.equal(run(single, [bash]), 'note')
  for (const code of [single, "return tools.read({path:'a'})", "return tools.definitions({names:['one']})"]) {
    assert.equal(run(code, []), 'blocked')
  }
  reset()
  assert.equal(run(single, [bash]), 'ok')
})

test('count executions before the note and let batches run after it', () => {
  for (const [code, calls] of [
    ["const sh=c=>tools.bash({command:c}); return Promise.allSettled([sh('grep a x'),sh('grep b x')])", [bash, bash]],
    ["return ['x','y'].map(path=>tools.read({path}))", [{ name: 'read' }, { name: 'read' }]],
    ["return tools.bash({command:'ls x; ls y'})", [{ name: 'bash', args: '{"command":"ls x; ls y"}' }]],
    ["return tools.bash({command:'ls | xargs cat'})", [{ name: 'bash', args: '{"command":"ls | xargs cat"}' }]],
    ["return tools.definitions({names:['a','b']})", [{ name: 'definitions', args: '{"names":["a","b"]}' }]],
  ]) {
    assert.equal(guard().run(code, calls), 'ok')
    const { run } = guard()
    assert.equal(run(single, [bash]), 'note')
    assert.equal(run(code, calls), 'ok')
    assert.equal(run(single, [bash]), 'ok')
  }
})
