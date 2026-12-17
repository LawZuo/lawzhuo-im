export type ConversationKind = 'private' | 'group'

export interface Conversation {
  id: string
  kind: ConversationKind
  name: string
  avatar?: string
  online?: boolean
  unread: number
  lastMessage?: string
  lastTime?: number
  pinned?: boolean
  dnd?: boolean
}

export interface ChatMessage {
  id: string
  conversationId: string
  senderId: string
  senderName?: string
  avatar?: string
  content: string
  type: number
  direction: 'in' | 'out'
  status: number
  sendTime: number
  renderAs?: 'text' | 'tip' | 'system'
  localId?: string
  seqNo?: string
  receipt?: boolean
  receiptOk?: boolean
  readedCount?: number
}

export type AppTab = 'chats' | 'contacts' | 'groups' | 'settings'

export interface ThemePreset {
  name: string
  value: string
}
