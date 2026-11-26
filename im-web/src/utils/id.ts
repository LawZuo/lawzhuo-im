let lastTimestamp = 0
let sequence = 0

/** 生成本地消息 ID。返回字符串以规避 JS 大整数精度问题。 */
export function nextLocalId(): string {
  const now = Date.now()
  if (now === lastTimestamp) {
    sequence = (sequence + 1) % 10000
  } else {
    lastTimestamp = now
    sequence = 0
  }
  return `${now}${String(sequence).padStart(4, '0')}`
}

export function randomDeviceId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `pc-${crypto.randomUUID()}`
  }
  return `pc-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
}
