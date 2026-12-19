import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

// A codemode script that only searches or reads one thing costs a whole model request, which rereads the whole
// context. Agents keep the habit of their own earlier scripts more than the rules of their prompt, so the note comes in
// the result itself, at the moment of the third such script in a row. The note alone still left agents making one read
// per script, so once it was shown, the next such script does not run.
const AFTER = 3
const NOTE = "This is one more script in a row that makes one read. Put all the reads of a step in one script, with the reads that you will most likely need next, such as: const [defs, hits] = await Promise.allSettled([tools.definitions({ names: ['draw', 'Stage'] }), tools.bash({ command: 'rg -n -C 20 \"fn draw\" crates/render' })])"
const REFUSAL = `This script did not run: it makes one read, after ${AFTER} such scripts in a row. ${NOTE.slice(NOTE.indexOf('Put all'))}`

// Static call sites do not count executions: a helper can run once per file.
// Refuse only a direct call. Let control flow run and count Pi's actual calls.
function directRead(code: string): boolean {
  const call = /^\s*(?:return\s+|(?:const|let|var)\s+\w+\s*=\s*)?(?:await\s+)?tools\.(read|definitions|bash)\s*\(\s*\{/.exec(code)
  if (!call || (code.match(/\btools\b/g) ?? []).length !== 1 || code.includes('${')) return false
  if (call[1] === 'read') return true
  if (call[1] === 'definitions') return /\bnames\s*:\s*\[\s*['"`][\w.$:]+['"`]\s*,?\s*\]/.test(code)
  const command = /^\s*command\s*:\s*(['"`])((?:\\.|(?!\1)[^\\\n])*)\1\s*[,}]/.exec(code.slice(call[0].length))
  return !!command && oneSearch(command[2])
}

function oneSearch(command: string): boolean {
  if (/[`]|\$\(/.test(command)) return false
  const search = command.trim()
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, 'arg')
    .replace(/^cd\s+[^\s;&|]+\s*&&\s*/, '')
  return /^(rg|grep|sed -n|cat|head|tail|ls|find|fd|git (show|log|diff|grep))(?:\s|$)/.test(search)
    && !/[;&\n>]|\\n|\|(?!\s*(?:head|tail|cut)\b)/.test(search)
}

function oneRead(details: unknown): boolean {
  const calls = (details as { calls?: { name: string; args: string }[] } | undefined)?.calls
  if (calls?.length !== 1) return false
  const { name, args } = calls[0]
  if (name === 'read') return true
  try {
    const input = JSON.parse(args)
    return name === 'definitions' ? input.names?.length === 1 : name === 'bash' && oneSearch(input.command)
  } catch {
    // Pi truncates long argument previews.
    return false
  }
}

export default function (pi: ExtensionAPI) {
  let streak = 0
  pi.on('before_agent_start', () => {
    streak = 0
  })
  pi.on('tool_call', event => {
    if (event.toolName !== 'codemode' || streak < AFTER || !directRead(String(event.input.code ?? ''))) return
    return { block: true, reason: REFUSAL }
  })
  pi.on('tool_result', event => {
    if (event.toolName !== 'codemode') return
    if (event.isError && !event.details) return
    streak = !event.isError && oneRead(event.details) ? streak + 1 : 0
    if (streak !== AFTER) return
    return { content: [...event.content, { type: 'text' as const, text: NOTE }], structuredContent: event.structuredContent }
  })
}
