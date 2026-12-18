import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

// A codemode script that only searches or reads one thing costs a whole model request, which rereads the whole
// context. Agents keep the habit of their own earlier scripts more than the rules of their prompt, so the note comes in
// the result itself, at the moment of the third such script in a row.
const READ = /\b(rg|grep|sed -n|cat|head|tail|ls|find|fd|git (show|log|diff|grep))\b|tools\.(read|definitions)\(/
const AFTER = 3
const NOTE = "This is one more script in a row that makes one read. Put all the reads of a step in one script, with the reads that you will most likely need next, such as: const [defs, hits] = await Promise.allSettled([tools.definitions({ names: ['draw', 'Stage'] }), tools.bash({ command: 'rg -n -C 20 \"fn draw\" crates/render' })])"

export default function (pi: ExtensionAPI) {
  let streak = 0
  pi.on('before_agent_start', () => {
    streak = 0
  })
  pi.on('tool_result', event => {
    if (event.toolName !== 'codemode') return
    const code = String((event.input as { code?: unknown }).code ?? '')
    const calls = code.match(/tools\.\w+\(/g) ?? []
    streak = calls.length === 1 && READ.test(code) ? streak + 1 : 0
    if (streak < AFTER || event.isError) return
    return { content: [...event.content, { type: 'text' as const, text: NOTE }], structuredContent: event.structuredContent }
  })
}
