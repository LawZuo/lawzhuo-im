import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { api, clearToken, getToken, setToken, USE_MOCK } from '@/api'
import { mockUserProfiles } from '@/mock/data'
import { ImSocketClient, type ForceLogoutData, type FriendStatusData } from '@/services/ws'
import type {
  FriendRequestVO,
  FriendVO,
  GroupMemberVO,
  GroupMessageVO,
  GroupMessageHistoryDTO,
  GroupVO,
  PrivateMessageVO,
  UserProfileDTO,
  UserVO
} from '@/types/api'
import type { AppTab, ChatMessage, Conversation, ThemePreset } from '@/types/chat'
import { applyBrandColor } from '@/utils/color'
import { nextLocalId, randomDeviceId } from '@/utils/id'
import { formatMessagePreview, MAX_FILE_NAME_LENGTH, MAX_UPLOAD_SIZE, MESSAGE_TYPE } from '@/utils/message'
import { normalizeTerminal, terminalLabel } from '@/utils/presence'

const THEME_COLOR_KEY = 'im-web-theme-color'
const DARK_KEY = 'im-web-dark'
const FONT_SCALE_KEY = 'im-web-font-scale'
const DEVICE_KEY = 'im-web-device-id'

/** 退出时清空本应用写入的所有本地缓存（token / 主题 / 暗黑 / 字号 / 设备 id）。 */
function clearLocalCache(): void {
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i)
    if (key && key.startsWith('im-web-')) keys.push(key)
  }
  keys.forEach((key) => localStorage.removeItem(key))
}

export const themePresets: ThemePreset[] = [
  { name: '海蓝', value: '#2f6bff' },
  { name: '靛青', value: '#4f46e5' },
  { name: '青碧', value: '#0d9488' },
  { name: '松绿', value: '#16a34a' },
  { name: '琥珀', value: '#d97706' },
  { name: '珊瑚', value: '#e11d48' },
  { name: '紫罗兰', value: '#7c3aed' }
]

function readStoredColor(): string {
  return localStorage.getItem(THEME_COLOR_KEY) || '#2f6bff'
}

function readStoredScale(): number {
  const value = Number(localStorage.getItem(FONT_SCALE_KEY))
  return Number.isFinite(value) && value >= 0.85 && value <= 1.3 ? value : 1
}

function getDeviceId(): string {
  let value = localStorage.getItem(DEVICE_KEY)
  if (!value) {
    value = randomDeviceId()
    localStorage.setItem(DEVICE_KEY, value)
  }
  return value
}

export const useAppStore = defineStore('app', () => {
  // ---------- 外观设置 ----------
  const brandColor = ref(readStoredColor())
  const dark = ref(localStorage.getItem(DARK_KEY) === '1')
  const fontScale = ref(readStoredScale())

  watch(
    [brandColor, dark, fontScale],
    ([color, isDark, scale]) => {
      applyBrandColor(color)
      document.documentElement.classList.toggle('dark', isDark)
      document.documentElement.style.setProperty('--font-scale', String(scale))
      localStorage.setItem(THEME_COLOR_KEY, color)
      localStorage.setItem(DARK_KEY, isDark ? '1' : '0')
      localStorage.setItem(FONT_SCALE_KEY, String(scale))
    },
    { immediate: true }
  )

  function setBrandColor(color: string) {
    brandColor.value = color
  }

  function toggleDark() {
    dark.value = !dark.value
  }

  function setFontScale(scale: number) {
    fontScale.value = Math.min(1.3, Math.max(0.85, Number(scale.toFixed(2))))
  }

  // ---------- 会话与业务数据 ----------
  const useMock = USE_MOCK
  const token = ref<string | null>(getToken())
  const currentUser = ref<UserVO | null>(null)
  const friends = ref<FriendVO[]>([])
  const groups = ref<GroupVO[]>([])
  // 当前打开群的成员列表（GET /group/members）
  const groupMembers = ref<GroupMemberVO[]>([])
  const requests = ref<FriendRequestVO[]>([])
  // 收到的好友申请：后端 requestList 只返回「我发出的」，收到的只能靠 WS cmd=5 推送维护
  const incomingRequests = ref<FriendRequestVO[]>([])
  const conversations = ref<Conversation[]>([])
  const messages = ref<Record<string, ChatMessage[]>>({})
  const onlineTerminals = ref<Record<string, number[]>>({})
  const onlineIds = computed(() => Object.keys(onlineTerminals.value).filter((id) => onlineTerminals.value[id].length > 0))
  const userCards = ref<Record<string, UserVO>>({})
  const activeId = ref<string>('')
  const activeTab = ref<AppTab>('chats')
  const socketStatus = ref<'offline' | 'connecting' | 'online'>('offline')
  const forceLogoutReason = ref<string>('')
  const connectionNotice = ref<string>('')

  let socket: ImSocketClient | null = null
  let groupOfflineMinId = '0'
  const groupReadPositions = new Map<string, string>()
  let presenceRequestVersion = 0
  let presenceRevision = 0
  const terminalRevisions = new Map<string, number>()

  const activeConversation = computed(() =>
    conversations.value.find((conversation) => conversation.id === activeId.value) || null
  )
  const activeMessages = computed(() => messages.value[activeId.value] || [])
  const totalUnread = computed(() =>
    conversations.value.reduce((sum, conversation) => sum + conversation.unread, 0)
  )
  // 当前用户在线状态：来自 /api/user/self 返回的 online 字段
  const selfOnline = computed(() => currentUser.value?.online === true)
  // 待处理的好友申请（收到的、status=0），用于通讯录标记点与列表展示
  const pendingIncomingRequests = computed(() =>
    incomingRequests.value
      .filter((request) => String(request.toUserId) === String(currentUser.value?.id) && request.status === 0)
      .sort((a, b) => Number(b.applyTime || 0) - Number(a.applyTime || 0))
  )

  function friendName(id: string): string {
    if (currentUser.value?.id === id) return currentUser.value.nickName
    return friends.value.find((friend) => friend.id === id)?.nickName
      || groups.value.find((group) => group.id === id)?.showGroupName
      || groups.value.find((group) => group.id === id)?.name
      || `用户 ${id}`
  }

  function isOnline(id: string): boolean {
    return onlineIds.value.includes(id)
  }

  function rememberUsers(users: UserVO[]) {
    const cards = { ...userCards.value }
    for (const user of users) {
      if (user?.id) {
        const id = String(user.id)
        cards[id] = Object.hasOwn(onlineTerminals.value, id) ? { ...user, online: isOnline(id) } : user
      }
    }
    userCards.value = cards
  }

  function userInfo(id: string): UserVO | null {
    if (currentUser.value && String(currentUser.value.id) === id) return currentUser.value
    return userCards.value[id] || null
  }

  async function updateProfile(changes: Partial<Omit<UserProfileDTO, 'id' | 'userName'>>) {
    const user = currentUser.value
    const sessionToken = token.value
    if (!user) throw new Error('请先登录')
    const dto: UserProfileDTO = {
      id: user.id,
      userName: user.userName,
      nickName: changes.nickName?.trim() ?? user.nickName,
      signature: changes.signature ?? user.signature,
      headImage: changes.headImage ?? user.headImage,
      headImageThumb: changes.headImageThumb ?? user.headImageThumb
    }
    if (!dto.nickName || dto.nickName.length > 20) throw new Error('昵称不能为空且不能超过20个字符')
    if ((dto.signature?.length || 0) > 128) throw new Error('个性签名不能超过128个字符')
    await api.user.update(dto)
    if (currentUser.value !== user || token.value !== sessionToken) throw new Error('登录状态已变更，请重新操作')
    Object.assign(user, dto)
  }

  function isFriend(id: string): boolean {
    return friends.value.some((friend) => String(friend.id) === id && !friend.deleted)
  }

  function sortConversations() {
    conversations.value.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return (b.lastTime || 0) - (a.lastTime || 0)
    })
  }

  function syncGroupUnread(groupId: string) {
    const conversation = conversations.value.find((item) => item.id === groupId && item.kind === 'group')
    if (!conversation) return
    // 群消息以已读状态为准；列表重建、重复补拉都能恢复同一个计数。
    conversation.unread = (messages.value[groupId] || []).filter((item) =>
      item.direction === 'in' && item.status !== 3 && item.type >= 0 && item.type < 10 && item.renderAs === 'text'
    ).length
  }

  function updateConversationLast(chat: ChatMessage, incoming: boolean) {
    const conversation = conversations.value.find((item) => item.id === chat.conversationId)
    if (!conversation) return
    if (!conversation.lastTime || chat.sendTime >= conversation.lastTime) {
      conversation.lastMessage = formatMessagePreview(chat)
      conversation.lastTime = chat.sendTime
    }
    if (incoming && (activeId.value !== chat.conversationId || activeTab.value !== 'chats' || document.visibilityState === 'hidden')) {
      conversation.unread += 1
    }
    sortConversations()
  }

  function upsertMessage(chat: ChatMessage, incoming = false) {
    const list = messages.value[chat.conversationId] || []
    const index = list.findIndex(
      (item) => item.id === chat.id || (chat.localId && item.localId === chat.localId)
    )
    if (index >= 0) {
      const previous = list[index]
      list[index] = {
        ...previous, ...chat,
        status: previous.status === 3 && chat.status === 1 ? 3 : chat.status,
        readedCount: previous.readedCount == null && chat.readedCount == null ? undefined : Math.max(previous.readedCount || 0, chat.readedCount || 0),
        receiptOk: previous.receiptOk || chat.receiptOk
      }
    } else list.push(chat)
    list.sort((a, b) => a.sendTime - b.sendTime)
    messages.value = { ...messages.value, [chat.conversationId]: list }
    updateConversationLast(chat, incoming && index < 0)
  }

  function fromVo(vo: PrivateMessageVO, conversationId: string): ChatMessage {
    const outgoing = String(vo.sendId) === String(currentUser.value?.id)
    return {
      id: String(vo.id || vo.localId || nextLocalId()),
      localId: vo.localId,
      conversationId,
      senderId: String(vo.sendId),
      senderName: outgoing ? currentUser.value?.nickName : friendName(String(vo.sendId)),
      content: vo.content || '',
      type: vo.type,
      direction: outgoing ? 'out' : 'in',
      status: vo.status ?? 1,
      sendTime: Number(vo.sendTime) || Date.now(),
      renderAs: vo.type >= 20 && vo.type < 100 ? 'tip' : 'text'
    }
  }

  function fromGroupVo(vo: GroupMessageVO, groupId: string): ChatMessage {
    return {
      ...fromVo({ ...vo, sendId: String(vo.sendId || ''), content: vo.content || '', type: vo.type ?? 0, sendTime: vo.sendTime || 0 }, groupId),
      senderName: vo.sendNickName || friendName(String(vo.sendId || '')),
      seqNo: vo.seqNo == null ? undefined : String(vo.seqNo),
      // UI 的 status=2 表示发送失败，服务端的 2 表示撤回。
      status: vo.status === 3 ? 3 : 1,
      renderAs: vo.deleted || vo.status === 2 || (vo.type ?? 0) >= 20 ? 'tip' : 'text',
      content: vo.deleted ? '消息已删除' : vo.status === 2 ? '消息已撤回' : vo.content || '',
      ...(vo.receipt == null ? {} : { receipt: vo.receipt }),
      ...(vo.receiptOk == null ? {} : { receiptOk: vo.receiptOk }),
      ...(vo.readedCount == null ? {} : { readedCount: vo.readedCount })
    }
  }

  function handleGroupMessage(vo: GroupMessageVO, offline = false) {
    if (vo.groupId == null) return
    const groupId = String(vo.groupId)
    if (vo.type === 11) {
      if (String(vo.sendId) === String(currentUser.value?.id)) {
        for (const item of messages.value[groupId] || []) {
          if (item.direction === 'in') item.status = 3
        }
        syncGroupUnread(groupId)
      }
      return
    }
    if (vo.type === 12) {
      const item = messages.value[groupId]?.find((item) => item.id === String(vo.id) || Boolean(vo.localId && item.localId === vo.localId))
      if (item) {
        item.readedCount = vo.readedCount ?? item.readedCount
        item.receiptOk = vo.receiptOk ?? item.receiptOk
      }
      return
    }
    ensureConversation(groupId, 'group', friendName(groupId))
    const incoming = String(vo.sendId) !== String(currentUser.value?.id)
    upsertMessage(fromGroupVo(vo, groupId), incoming && (!offline || vo.status !== 3))
    syncGroupUnread(groupId)
  }

  async function refreshGroupOffline() {
    const userId = currentUser.value?.id
    const list = await api.group.loadOffline(groupOfflineMinId)
    if (!userId || currentUser.value?.id !== userId) return
    for (const vo of list) {
      handleGroupMessage(vo, true)
      if (vo.id && BigInt(vo.id) > BigInt(groupOfflineMinId)) groupOfflineMinId = String(vo.id)
    }
  }

  async function markGroupRead(groupId: string, messageId: string) {
    if (BigInt(messageId) <= BigInt(groupReadPositions.get(groupId) || '0')) return
    const userId = currentUser.value?.id
    await api.group.readed(groupId, messageId)
    if (!userId || currentUser.value?.id !== userId) return
    const position = BigInt(messageId) > BigInt(groupReadPositions.get(groupId) || '0') ? messageId : groupReadPositions.get(groupId)!
    groupReadPositions.set(groupId, position)
    const list = messages.value[groupId] || []
    for (const item of list) {
      if (item.direction === 'in' && /^\d+$/.test(item.id) && BigInt(item.id) <= BigInt(position)) item.status = 3
    }
    syncGroupUnread(groupId)
  }

  async function findGroupReadedUsers(groupId: string, messageId: string) {
    return api.group.findReadedUsers(groupId, messageId)
  }

  async function loadGroupHistory(dto: GroupMessageHistoryDTO) {
    const list = await api.group.history(dto)
    return list.map((vo) => fromGroupVo(vo, dto.groupId))
  }

  function ensureConversation(id: string, kind: 'private' | 'group', name: string, pinned = false, dnd = false) {
    if (!conversations.value.some((item) => item.id === id)) {
      conversations.value.push({
        id,
        kind,
        name,
        pinned,
        dnd,
        online: kind === 'private' ? isOnline(id) : undefined,
        unread: 0
      })
    }
  }

  async function refreshFriends() {
    const list = await api.friend.list()
    friends.value = list.filter((friend) => !friend.deleted)
    for (const friend of friends.value) {
      ensureConversation(friend.id, 'private', friend.nickName, Boolean(friend.isTop), Boolean(friend.isDnd))
      const conversation = conversations.value.find((item) => item.id === friend.id && item.kind === 'private')
      if (conversation) {
        conversation.name = friend.nickName
        conversation.pinned = Boolean(friend.isTop)
        conversation.dnd = Boolean(friend.isDnd)
      }
    }
    sortConversations()
    await refreshFriendPresence().catch(() => undefined)
  }

  function setUserTerminals(id: string, terminals: number[]) {
    onlineTerminals.value[id] = [...new Set(terminals)]
    const online = terminals.length > 0
    const conversation = conversations.value.find((item) => item.id === id && item.kind === 'private')
    if (conversation) conversation.online = online
    const card = userCards.value[id]
    if (card) card.online = online
    for (const member of groupMembers.value) {
      if (String(member.userId) === id) member.online = online
    }
  }

  function onlineTerminalLabels(id: string): string[] {
    return [...(onlineTerminals.value[id] || [])]
      .sort((a, b) => a - b)
      .map(terminalLabel)
      .filter(Boolean)
  }

  async function refreshFriendPresence() {
    const version = ++presenceRequestVersion
    const revision = presenceRevision
    const userId = currentUser.value?.id
    const ids = friends.value.map((friend) => String(friend.id))
    const friendIds = new Set(ids)
    for (const id of Object.keys(onlineTerminals.value)) {
      if (!friendIds.has(id)) setUserTerminals(id, [])
    }
    if (!ids.length) return
    const list = await api.friend.online()
    if (version !== presenceRequestVersion || !userId || currentUser.value?.id !== userId) return
    const snapshot = new Map<string, number[]>()
    for (const item of list) {
      if (item.online === false) continue
      const uid = String(item.userId)
      const terminal = normalizeTerminal(item.terminal)
      if (terminal === null) continue
      const prev = snapshot.get(uid) || []
      prev.push(terminal)
      snapshot.set(uid, prev)
    }
    for (const id of ids) {
      if (!isFriend(id)) continue
      const terminals = new Set(snapshot.get(id) || [])
      // HTTP 请求期间到达的 WS 状态优先，逐个终端合并，避免旧快照覆盖新推送。
      for (const terminal of [0, 1, 2]) {
        if ((terminalRevisions.get(`${id}:${terminal}`) || 0) > revision) {
          if (onlineTerminals.value[id]?.includes(terminal)) terminals.add(terminal)
          else terminals.delete(terminal)
        }
      }
      setUserTerminals(id, [...terminals])
    }
  }

  function applyGroups(list: GroupVO[]) {
    groups.value = list.filter((group) => !group.quit && !group.dissolve)
    const groupIds = new Set(groups.value.map((group) => group.id))
    conversations.value = conversations.value.filter(
      (conversation) => conversation.kind !== 'group' || groupIds.has(conversation.id)
    )
    for (const group of groups.value) {
      ensureConversation(group.id, 'group', group.showGroupName || group.name, Boolean(group.isTop), Boolean(group.isDnd))
      const conversation = conversations.value.find((item) => item.id === group.id && item.kind === 'group')
      if (conversation) {
        conversation.name = group.showGroupName || group.name
        conversation.pinned = Boolean(group.isTop)
        conversation.dnd = Boolean(group.isDnd)
      }
      syncGroupUnread(group.id)
    }
    if (activeId.value && !conversations.value.some((item) => item.id === activeId.value)) {
      activeId.value = ''
    }
    sortConversations()
  }

  async function refreshGroups() {
    // 本地未持久化群列表，每次以 version=0 获取全量，避免用增量响应覆盖列表。
    applyGroups(await api.group.list(0))
  }

  async function refreshRequests() {
    requests.value = await api.friend.requestList()
  }

  async function loadWorkspace() {
    const user = await api.user.self()
    currentUser.value = user

    const [friendList, groupList, requestList, offline] = await Promise.all([
      api.friend.list(),
      api.group.list(0),
      api.friend.requestList(),
      api.message.loadOffline(0)
    ])

    friends.value = friendList.filter((friend) => !friend.deleted)
    requests.value = requestList

    if (useMock) {
      rememberUsers(mockUserProfiles)
    }
    await refreshFriendPresence().catch(() => undefined)

    conversations.value = []
    for (const friend of friends.value) {
      ensureConversation(friend.id, 'private', friend.nickName, Boolean(friend.isTop), Boolean(friend.isDnd))
    }
    applyGroups(groupList)

    for (const vo of offline) {
      const outgoing = String(vo.sendId) === String(user.id)
      const peerId = outgoing ? String(vo.recvId) : String(vo.sendId)
      if (!peerId) continue
      ensureConversation(peerId, 'private', friendName(peerId))
      upsertMessage(fromVo(vo, peerId), !outgoing)
    }

    await refreshGroupOffline()

    // 等用户打开会话后再同步已读，避免登录时自动消掉首个群聊的离线未读数。
    sortConversations()
  }

  // ---------- WebSocket ----------
  function handlePrivateMessage(vo: PrivateMessageVO) {
    const outgoing = String(vo.sendId) === String(currentUser.value?.id)
    const peerId = outgoing ? String(vo.recvId) : String(vo.sendId)
    if (!peerId) return
    ensureConversation(peerId, 'private', friendName(peerId))
    upsertMessage(fromVo(vo, peerId), !outgoing)
  }

  function handleFriendStatus(status: FriendStatusData) {
    const id = String(status.userId)
    const terminal = normalizeTerminal(status.terminal)
    if (!isFriend(id) || terminal === null || typeof status.online !== 'boolean') return
    terminalRevisions.set(`${id}:${terminal}`, ++presenceRevision)
    const terminals = new Set(onlineTerminals.value[id] || [])
    if (status.online) terminals.add(terminal)
    else terminals.delete(terminal)
    setUserTerminals(id, [...terminals])
  }

  /**
   * 识别 cmd=5 系统消息中 code=10 的好友申请，保存到本地收到的申请列表。
   * 返回 true 表示已作为好友申请处理，调用方不再走通用系统消息兜底。
   */
  function handleIncomingFriendRequest(data: unknown): boolean {
    const payload = data && typeof data === 'object' ? data as Record<string, unknown> : null
    if (!payload || Number(payload.code) !== 10) return false

    const fromUserId = payload.fromUserId == null ? '' : String(payload.fromUserId)
    const toUserId = payload.toUserId == null ? '' : String(payload.toUserId)
    if (!fromUserId || !toUserId) return false
    // 只认发给当前用户的申请，避免误收广播帧
    if (!currentUser.value || toUserId !== String(currentUser.value.id)) return false

    const rawId = payload.id == null ? '' : String(payload.id)
    const request: FriendRequestVO = {
      id: rawId && rawId !== 'null' ? rawId : `req-${fromUserId}`,
      code: 10,
      fromUserId,
      toUserId,
      message: payload.message == null ? undefined : String(payload.message),
      status: Number(payload.status ?? 0),
      applyTime: Number(payload.applyTime) || Date.now(),
      handleTime: payload.handleTime == null ? undefined : Number(payload.handleTime),
      version: payload.version == null ? undefined : Number(payload.version)
    }

    const index = incomingRequests.value.findIndex((item) => String(item.fromUserId) === fromUserId)
    if (index >= 0) incomingRequests.value.splice(index, 1, request)
    else incomingRequests.value.unshift(request)

    // 申请人通常不在好友/用户卡片里，异步拉取资料用于展示真实头像与昵称
    if (!userCards.value[fromUserId] && !useMock) {
      void api.user.find(fromUserId)
        .then((user) => user && rememberUsers([user]))
        .catch(() => undefined)
    }
    return true
  }

  function handleForceLogout(data: ForceLogoutData) {
    const reasons: Record<number, string> = {
      1: '你的账号已在其他设备登录，当前连接已断开',
      2: '账号已被封禁',
      3: '账号已注销'
    }
    forceLogoutReason.value = data.reason || reasons[data.type] || '你已被强制下线'
    socketStatus.value = 'offline'
    disconnectSocket()
    clearToken()
    token.value = null
  }

  function connectSocket() {
    disconnectSocket()
    if (!token.value) return
    socketStatus.value = 'connecting'
    socket = new ImSocketClient(
      token.value,
      getDeviceId(),
      {
        onOpen: () => {
          socketStatus.value = 'connecting'
          connectionNotice.value = ''
        },
        onClose: () => {
          if (!forceLogoutReason.value) socketStatus.value = 'offline'
        },
        onError: (message) => {
          connectionNotice.value = message
        },
        onLoginOk: () => {
          socketStatus.value = 'online'
          void refreshFriendPresence().catch((error) => {
            connectionNotice.value = error instanceof Error ? error.message : '好友在线状态同步失败'
          })
          void refreshGroupOffline().catch((error) => {
            connectionNotice.value = error instanceof Error ? error.message : '群聊离线消息同步失败'
          })
        },
        onForceLogout: handleForceLogout,
        onPrivateMessage: handlePrivateMessage,
        onFriendStatus: handleFriendStatus,
        onFriendDelete: removeFriendLocally,
        onFriendDnd: applyFriendDnd,
        onFriendTop: applyFriendTop,
        onGroupMessage: handleGroupMessage,
        onSystemMessage: (data) => {
          // code=10 好友申请：更新通讯录申请列表，不写入当前会话
          if (handleIncomingFriendRequest(data)) return
          if (!activeId.value) return
          const content = typeof data === 'object' && data !== null
            ? (data as Record<string, unknown>).content
            : data
          upsertMessage(
            {
              id: nextLocalId(),
              conversationId: activeId.value,
              senderId: 'system',
              content: String(content || '收到一条系统通知'),
              type: 21,
              direction: 'in',
              status: 1,
              sendTime: Date.now(),
              renderAs: 'tip'
            },
            true
          )
        }
      },
      useMock
    )
    socket.connect()
  }

  function disconnectSocket() {
    socket?.close()
    socket = null
    socketStatus.value = 'offline'
  }

  // ---------- 用户操作 ----------
  async function login(username: string, password: string) {
    const result = await api.auth.login({ terminal: 2, username, password })
    setToken(result.accessToken)
    token.value = result.accessToken
    forceLogoutReason.value = ''
    activeId.value = ''
    await loadWorkspace()
    connectSocket()
  }

  function logout() {
    disconnectSocket()
    clearLocalCache()
    token.value = null
    currentUser.value = null
    friends.value = []
    groups.value = []
    groupMembers.value = []
    requests.value = []
    incomingRequests.value = []
    conversations.value = []
    messages.value = {}
    groupOfflineMinId = '0'
    groupReadPositions.clear()
    onlineTerminals.value = {}
    presenceRequestVersion += 1
    terminalRevisions.clear()
    userCards.value = {}
    activeId.value = ''
    activeTab.value = 'chats'
    connectionNotice.value = ''
    forceLogoutReason.value = ''
  }

  async function restoreSession(): Promise<boolean> {
    if (!token.value) return false
    try {
      await loadWorkspace()
      connectSocket()
      return true
    } catch {
      logout()
      return false
    }
  }

  function openConversation(id: string) {
    activeId.value = id
    activeTab.value = 'chats'
    const conversation = conversations.value.find((item) => item.id === id)
    if (conversation?.kind === 'private') conversation.unread = 0
  }

  function mockAutoReply(conversationId: string) {
    const replies = ['收到，我看一下～', '好的，稍后给你回复。', '👌', '这个想法不错。', '我这边确认一下。']
    const content = replies[Math.floor(Math.random() * replies.length)]
    socket?.emitMockFrame({
      cmd: 3,
      data: {
        id: nextLocalId(),
        localId: nextLocalId(),
        sendId: conversationId,
        recvId: String(currentUser.value?.id),
        content,
        type: 0,
        status: 1,
        sendTime: Date.now()
      }
    })
  }

  async function sendPayload(
    conversation: Conversation,
    type: number,
    content: string,
    receipt = false
  ) {
    const localId = nextLocalId()
    const draft: ChatMessage = {
      id: localId,
      localId,
      conversationId: conversation.id,
      senderId: String(currentUser.value?.id || ''),
      senderName: currentUser.value?.nickName,
      content,
      type,
      direction: 'out',
      status: 0,
      sendTime: Date.now(),
      renderAs: 'text'
    }
    upsertMessage(draft)

    try {
      const saved = conversation.kind === 'private'
        ? await api.message.sendPrivate({ localId, recvId: conversation.id, content, type })
        : await api.group.sendMessage({ localId, groupId: conversation.id, content, type, receipt })
      upsertMessage({
        ...draft,
        id: String(saved.id || localId),
        status: 1,
        sendTime: Number(saved.sendTime) || draft.sendTime,
        ...(conversation.kind === 'group' ? {
          seqNo: saved.seqNo == null ? undefined : String(saved.seqNo),
          receipt: (saved as GroupMessageVO).receipt ?? receipt,
          receiptOk: (saved as GroupMessageVO).receiptOk,
          readedCount: (saved as GroupMessageVO).readedCount ?? 0
        } : {})
      })
      if (useMock && conversation.kind === 'private') mockAutoReply(conversation.id)
    } catch (error) {
      upsertMessage({ ...draft, status: 2 })
      throw error
    }
  }

  async function sendText(rawContent: string, receipt = false) {
    const conversation = activeConversation.value
    const content = rawContent.trim()
    if (!conversation || !content) return
    await sendPayload(conversation, MESSAGE_TYPE.TEXT, content, receipt)
  }

  async function sendImage(file: File, receipt = false) {
    const conversation = activeConversation.value
    if (!conversation) return
    if (!file.type.startsWith('image/')) throw new Error('请选择图片文件')
    if (!file.size) throw new Error('图片文件不能为空')
    if (file.size > MAX_UPLOAD_SIZE) throw new Error('图片大小不能超过 20MB')
    if (file.name.length > MAX_FILE_NAME_LENGTH) throw new Error(`文件名长度不能超过 ${MAX_FILE_NAME_LENGTH} 个字符`)

    const uploaded = await api.upload.image(file, { isPermanent: true, thumbSize: 50 })
    if (!uploaded.originUrl && !uploaded.thumbUrl) throw new Error('图片上传失败，未返回有效地址')
    const content = JSON.stringify({
      originUrl: uploaded.originUrl || uploaded.thumbUrl,
      thumbUrl: uploaded.thumbUrl || uploaded.originUrl,
      ...(uploaded.width ? { width: uploaded.width } : {}),
      ...(uploaded.height ? { height: uploaded.height } : {})
    })
    await sendPayload(conversation, MESSAGE_TYPE.IMAGE, content, receipt)
  }

  async function sendFile(file: File, receipt = false) {
    const conversation = activeConversation.value
    if (!conversation) return
    if (!file.size) throw new Error('文件不能为空')
    if (file.size > MAX_UPLOAD_SIZE) throw new Error('文件大小不能超过 20MB')
    if (file.name.length > MAX_FILE_NAME_LENGTH) throw new Error(`文件名长度不能超过 ${MAX_FILE_NAME_LENGTH} 个字符`)

    const url = await api.upload.file(file)
    if (!url) throw new Error('文件上传失败，未返回有效地址')
    const content = JSON.stringify({
      name: file.name,
      size: file.size,
      url
    })
    await sendPayload(conversation, MESSAGE_TYPE.FILE, content, receipt)
  }

  async function sendFriendRequest(toUserId: string, message?: string) {
    await api.friend.requestAdd(toUserId, message)
    await Promise.all([refreshRequests(), refreshFriends()])
  }

  async function handleFriendRequest(fromUserId: string, status: 1 | 2) {
    await api.friend.requestHandle(fromUserId, status)
    incomingRequests.value = incomingRequests.value.filter(
      (request) => String(request.fromUserId) !== String(fromUserId)
    )
    await Promise.all([refreshRequests(), refreshFriends()])
  }

  function applyFriendDnd(friendId: string, isDnd: boolean) {
    const id = String(friendId)
    const friend = friends.value.find((item) => String(item.id) === id)
    if (friend) friend.isDnd = isDnd
    const conversation = conversations.value.find((item) => item.id === id && item.kind === 'private')
    if (conversation) conversation.dnd = isDnd
  }

  function applyFriendTop(friendId: string, isTop: boolean) {
    const id = String(friendId)
    const friend = friends.value.find((item) => String(item.id) === id)
    if (friend) friend.isTop = isTop
    const conversation = conversations.value.find((item) => item.id === id && item.kind === 'private')
    if (conversation) conversation.pinned = isTop
    sortConversations()
  }

  function removeFriendLocally(friendId: string) {
    const id = String(friendId)
    friends.value = friends.value.filter((item) => String(item.id) !== id)
    conversations.value = conversations.value.filter(
      (item) => !(item.kind === 'private' && item.id === id)
    )
    delete messages.value[id]
    setUserTerminals(id, [])
    if (activeId.value === id) activeId.value = ''
    sortConversations()
  }

  async function deleteFriend(friendId: string) {
    await api.friend.delete(friendId)
    removeFriendLocally(friendId)
  }

  async function setFriendDnd(friendId: string, isDnd: boolean) {
    await api.friend.setDnd({ friendId, isDnd })
    applyFriendDnd(friendId, isDnd)
  }

  async function setFriendTop(friendId: string, isTop: boolean) {
    await api.friend.setTop({ friendId, isTop })
    applyFriendTop(friendId, isTop)
  }

  async function createGroup(userIds: string[]) {
    const group = await api.group.create({ userIds })
    ensureConversation(group.id, 'group', group.showGroupName || group.name, group.isTop)
    groups.value = [...groups.value.filter((item) => item.id !== group.id), group]
    if (useMock) messages.value = { ...messages.value, [group.id]: [] }
    openConversation(group.id)
    return group
  }

  /** 加载群成员（已退出的成员不展示），version=0 拉全量。 */
  async function loadGroupMembers(groupId: string, version = 0) {
    const list = await api.group.members(groupId, version)
    groupMembers.value = list.filter((member) => !member.quit)
  }

  /** 邀请好友进群，成功后刷新成员列表。 */
  async function inviteGroupMembers(groupId: string, friendIds: string[]) {
    await api.group.invite({ groupId, friendIds })
    await loadGroupMembers(groupId)
  }

  /** 保存个人群设置，保留其他独立请求已更新的群名、公告。 */
  async function updateGroup(dto: Partial<GroupVO> & { id: string }) {
    const response = await api.group.edit(dto)
    const current = groups.value.find((item) => item.id === response.id)
    const updated: GroupVO = current ? {
      ...current,
      remarkNickName: response.remarkNickName,
      remarkGroupName: response.remarkGroupName,
      showNickName: response.showNickName,
      showGroupName: response.remarkGroupName?.trim() ? response.remarkGroupName : current.name,
      version: response.version,
      ...(dto.headImage === undefined ? {} : { headImage: response.headImage }),
      ...(dto.headImageThumb === undefined ? {} : { headImageThumb: response.headImageThumb })
    } : response
    groups.value = groups.value.map((item) => (item.id === updated.id ? updated : item))
    const conversation = conversations.value.find((item) => item.id === updated.id && item.kind === 'group')
    if (conversation) {
      conversation.name = updated.showGroupName || updated.name
      conversation.pinned = Boolean(updated.isTop)
    }
    return updated
  }

  async function editGroupName(groupId: string, rawName: string) {
    const name = rawName.trim()
    if (!name || name.length > 64) throw new Error('群名称不能为空且不能超过64个字符')
    await api.group.editName({ id: groupId, name })
    const group = groups.value.find((item) => item.id === groupId)
    if (group) {
      group.name = name
      group.showGroupName = group.remarkGroupName?.trim() ? group.remarkGroupName : name
      const conversation = conversations.value.find((item) => item.id === groupId && item.kind === 'group')
      if (conversation) conversation.name = group.showGroupName
    }
  }

  async function editGroupNotice(groupId: string, notice: string) {
    if (notice.length > 1024) throw new Error('群公告不能超过1024个字符')
    await api.group.editNotice({ id: groupId, notice })
    const group = groups.value.find((item) => item.id === groupId)
    if (group) group.notice = notice
  }

  /** 本地移除某个群（退出/解散后调用），并清理会话与成员状态。 */
  function removeGroupLocally(groupId: string) {
    groups.value = groups.value.filter((item) => item.id !== groupId)
    conversations.value = conversations.value.filter(
      (item) => !(item.kind === 'group' && item.id === groupId)
    )
    delete messages.value[groupId]
    if (activeId.value === groupId) activeId.value = ''
    groupMembers.value = []
    sortConversations()
  }

  async function quitGroup(groupId: string) {
    await api.group.quit(groupId)
    removeGroupLocally(groupId)
  }

  async function dissolveGroup(groupId: string) {
    await api.group.dissolve(groupId)
    removeGroupLocally(groupId)
  }

  return {
    // 外观
    brandColor,
    dark,
    fontScale,
    setBrandColor,
    toggleDark,
    setFontScale,
    // 数据
    useMock,
    token,
    currentUser,
    friends,
    groups,
    groupMembers,
    requests,
    incomingRequests,
    pendingIncomingRequests,
    conversations,
    messages,
    onlineIds,
    onlineTerminals,
    activeId,
    activeTab,
    socketStatus,
    forceLogoutReason,
    connectionNotice,
    activeConversation,
    activeMessages,
    totalUnread,
    selfOnline,
    isOnline,
    onlineTerminalLabels,
    isFriend,
    friendName,
    userInfo,
    updateProfile,
    rememberUsers,
    // 操作
    login,
    logout,
    restoreSession,
    connectSocket,
    disconnectSocket,
    openConversation,
    sendText,
    sendImage,
    sendFile,
    refreshGroupOffline,
    markGroupRead,
    findGroupReadedUsers,
    loadGroupHistory,
    sendFriendRequest,
    handleFriendRequest,
    deleteFriend,
    setFriendDnd,
    setFriendTop,
    createGroup,
    loadGroupMembers,
    inviteGroupMembers,
    updateGroup,
    editGroupName,
    editGroupNotice,
    quitGroup,
    dissolveGroup,
    refreshFriends,
    refreshFriendPresence,
    refreshGroups,
    refreshRequests
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAppStore, import.meta.hot))
}
