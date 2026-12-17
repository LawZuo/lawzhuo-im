import type { GroupMessageVO, IMSendInfo, PrivateMessageVO } from '@/types/api'
import { normalizeTerminal } from '@/utils/presence'

export interface ForceLogoutData {
  type: number
  reason?: string | null
}

export interface FriendStatusData {
  userId: string
  terminal: number
  online: boolean
}

export interface SocketCallbacks {
  onOpen?: () => void
  onClose?: () => void
  onError?: (message: string) => void
  onLoginOk?: () => void
  onForceLogout?: (data: ForceLogoutData) => void
  onPrivateMessage?: (message: PrivateMessageVO) => void
  onGroupMessage?: (message: GroupMessageVO) => void
  onSystemMessage?: (data: unknown) => void
  onFriendStatus?: (status: FriendStatusData) => void
  onFriendDelete?: (friendId: string) => void
  onFriendDnd?: (friendId: string, isDnd: boolean) => void
  onFriendTop?: (friendId: string, isTop: boolean) => void
}

function parseFrame(text: string): IMSendInfo | null {
  try {
    return JSON.parse(text, (_key, value) => {
      if (typeof value === 'number' && !Number.isSafeInteger(value)) return String(value)
      return value
    }) as IMSendInfo
  } catch {
    return null
  }
}

function resolveWsUrl(): string {
  const configured = import.meta.env.VITE_WS_URL
  if (configured) return configured
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/im`
}

export class ImSocketClient {
  private ws: WebSocket | null = null
  private heartbeatTimer: number | null = null
  private reconnectTimer: number | null = null
  private manualClosed = false
  private retryCount = 0

  constructor(
    private readonly token: string,
    private readonly devId: string,
    private readonly callbacks: SocketCallbacks = {},
    private readonly mock = false
  ) {}

  connect(): void {
    this.manualClosed = false
    if (this.mock) {
      this.callbacks.onOpen?.()
      window.setTimeout(() => this.callbacks.onLoginOk?.(), 160)
      this.startHeartbeat()
      return
    }

    try {
      this.ws = new WebSocket(resolveWsUrl())
    } catch {
      this.callbacks.onError?.('WebSocket 地址无效')
      this.scheduleReconnect()
      return
    }

    this.ws.onopen = () => {
      this.retryCount = 0
      this.callbacks.onOpen?.()
      this.send({ cmd: 0, data: { accessToken: this.token, devId: this.devId } })
      this.startHeartbeat()
    }

    this.ws.onmessage = (event) => {
      const frame = parseFrame(String(event.data))
      if (frame) this.handleFrame(frame)
    }

    this.ws.onerror = () => {
      this.callbacks.onError?.('WebSocket 连接异常')
    }

    this.ws.onclose = () => {
      this.clearHeartbeat()
      this.callbacks.onClose?.()
      if (!this.manualClosed) this.scheduleReconnect()
    }
  }

  close(): void {
    this.manualClosed = true
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.clearHeartbeat()
    if (this.ws && this.ws.readyState < WebSocket.CLOSING) {
      this.ws.close()
    }
    this.ws = null
  }

  /** 演示模式下模拟服务端下行帧，真实模式下不使用。 */
  emitMockFrame(frame: IMSendInfo): void {
    if (!this.mock) return
    window.setTimeout(() => this.handleFrame(frame), 120)
  }

  private send(frame: IMSendInfo): void {
    if (this.mock) return
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(frame))
    }
  }

  private handleFrame(frame: IMSendInfo): void {
    const data = frame.data as Record<string, unknown> | null
    switch (frame.cmd) {
      case 0:
        this.callbacks.onLoginOk?.()
        break
      case 1:
        break
      case 2: {
        const forceLogout: ForceLogoutData = {
          type: Number(data?.type) || 1,
          reason: data?.reason == null ? null : String(data.reason)
        }
        this.callbacks.onForceLogout?.(forceLogout)
        break
      }
      case 3: {
        const message = data as unknown as PrivateMessageVO
        if (!message) break
        const msgType = Number(message.type)
        if (msgType === 81) {
          if (message.sendId != null) this.callbacks.onFriendDelete?.(String(message.sendId))
        } else if (msgType === 82) {
          try {
            const payload = JSON.parse(message.content) as Record<string, unknown> | null
            if (!payload || typeof payload.online !== 'boolean') break
            const terminal = normalizeTerminal(payload.terminal)
            // content 由 Fastjson 编码，内嵌 Long 可能是数字；外层 sendId 已按字符串序列化。
            const userId = message.sendId == null ? payload.userId : message.sendId
            if (terminal === null || userId == null || (typeof userId === 'number' && !Number.isSafeInteger(userId))) break
            this.callbacks.onFriendStatus?.({ userId: String(userId), terminal, online: payload.online })
          } catch {
            // 状态帧内容非法时忽略
          }
        } else if (msgType === 83) {
          if (message.recvId != null) {
            this.callbacks.onFriendDnd?.(String(message.recvId), String(message.content) === 'true')
          }
        } else if (msgType === 84) {
          if (message.recvId != null) {
            this.callbacks.onFriendTop?.(String(message.recvId), String(message.content) === 'true')
          }
        } else {
          this.callbacks.onPrivateMessage?.(message)
        }
        break
      }
      case 4:
        this.callbacks.onGroupMessage?.(data as unknown as GroupMessageVO)
        break
      case 5:
        this.callbacks.onSystemMessage?.(data)
        break
      default:
        break
    }
  }

  private startHeartbeat(): void {
    this.clearHeartbeat()
    this.heartbeatTimer = window.setInterval(() => {
      if (this.mock) return
      this.send({ cmd: 1, data: {} })
    }, 30_000)
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  private scheduleReconnect(): void {
    if (this.manualClosed || this.reconnectTimer !== null) return
    const delay = Math.min(2000 * 2 ** this.retryCount, 15000)
    this.retryCount += 1
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }
}
