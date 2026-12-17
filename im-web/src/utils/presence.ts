/** HTTP 在线终端返回枚举名称，WS 返回终端编号。 */
export function normalizeTerminal(value: unknown): number | null {
  switch (value) {
    case 0: case '0': case 'WEB': return 0
    case 1: case '1': case 'APP': return 1
    case 2: case '2': case 'PC': return 2
    default: return null
  }
}

export function terminalLabel(terminal: number): string {
  switch (terminal) {
    case 0: return 'Web'
    case 1: return 'APP'
    case 2: return 'PC'
    default: return ''
  }
}
