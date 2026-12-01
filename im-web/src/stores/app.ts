import { computed, ref, watch } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { api, clearToken, getToken, setToken, USE_MOCK } from '@/api'
import { mockGroupMessages, mockOnlineIds, mockUserProfiles } from '@/mock/data'
import { ImSocketClient, type ForceLogoutData, type FriendStatusData } from '@/services/ws'
import type {
  FriendRequestVO,
  FriendVO,
  GroupMemberVO,
  GroupVO,
  PrivateMessageVO,
  UserVO
} from '@/types/api'
import type { AppTab, ChatMessage, Conversation, ThemePreset } from '@/types/chat'
import { applyBrandColor } from '@/utils/color'
import { nextLocalId, randomDeviceId } from '@/utils/id'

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
  const onlineIds = ref<string[]>([])
  const userCards = ref<Record<string, UserVO>>({})
  const activeId = ref<string>('')
  const activeTab = ref<AppTab>('chats')
  const socketStatus = ref<'offline' | 'connecting' | 'online'>('offline')
  const forceLogoutReason = ref<string>('')
  const connectionNotice = ref<string>('')

  let socket: ImSocketClient | null = null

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
      if (user?.id) cards[String(user.id)] = user
    }
    userCards.value = cards
  }

  function userInfo(id: string): UserVO | null {
    if (currentUser.value && String(currentUser.value.id) === id) return currentUser.value
    return userCards.value[id] || null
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

  function updateConversationLast(chat: ChatMessage, incoming: boolean) {
    const conversation = conversations.value.find((item) => item.id === chat.conversationId)
    if (!conversation) return
    conversation.lastMessage = chat.renderAs === 'text' ? chat.content : `[${chat.type === 82 ? '状态' : '提示'}] ${chat.content}`
    conversation.lastTime = chat.sendTime
    if (incoming && activeId.value !== chat.conversationId) {
      conversation.unread += 1
    }
    sortConversations()
  }

  function upsertMessage(chat: ChatMessage, incoming = false) {
    const list = messages.value[chat.conversationId] || []
    const index = list.findIndex(
      (item) => item.id === chat.id || (chat.localId && item.localId === chat.localId)
    )
    if (index >= 0) list[index] = { ...list[index], ...chat }
    else list.push(chat)
    list.sort((a, b) => a.sendTime - b.sendTime)
    messages.value = { ...messages.value, [chat.conversationId]: list }
    updateConversationLast(chat, incoming)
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

  function ensureConversation(id: string, kind: 'private' | 'group', name: string, pinned = false) {
    if (!conversations.value.some((item) => item.id === id)) {
      conversations.value.push({
        id,
        kind,
        name,
        pinned,
        online: kind === 'private' ? isOnline(id) : undefined,
        unread: 0
      })
    }
  }

  async function refreshFriends() {
    const list = await api.friend.list()
    friends.value = list.filter((friend) => !friend.deleted)
    for (const friend of friends.value) {
      ensureConversation(friend.id, 'private', friend.nickName, friend.isTop)
    }
  }

  function applyGroups(list: GroupVO[]) {
    groups.value = list.filter((group) => !group.quit && !group.dissolve)
    const groupIds = new Set(groups.value.map((group) => group.id))
    conversations.value = conversations.value.filter(
      (conversation) => conversation.kind !== 'group' || groupIds.has(conversation.id)
    )
    for (const group of groups.value) {
      ensureConversation(group.id, 'group', group.showGroupName || group.name, group.isTop)
      const conversation = conversations.value.find((item) => item.id === group.id && item.kind === 'group')
      if (conversation) {
        conversation.name = group.showGroupName || group.name
        conversation.pinned = Boolean(group.isTop)
      }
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
      onlineIds.value = [...mockOnlineIds]
      rememberUsers(mockUserProfiles)
    } else if (friends.value.length > 0) {
      // 好友列表有数据时，才把所有好友 id 组合起来查询在线状态
      try {
        const online = await api.user.onlineTerminals(friends.value.map((friend) => friend.id))
        onlineIds.value = online.map((item) => String(item.userId))
      } catch {
        onlineIds.value = []
      }
    } else {
      onlineIds.value = []
    }

    conversations.value = []
    for (const friend of friends.value) {
      ensureConversation(friend.id, 'private', friend.nickName, friend.isTop)
    }
    applyGroups(groupList)

    for (const vo of offline) {
      const outgoing = String(vo.sendId) === String(user.id)
      const peerId = outgoing ? String(vo.recvId) : String(vo.sendId)
      if (!peerId) continue
      ensureConversation(peerId, 'private', friendName(peerId))
      upsertMessage(fromVo(vo, peerId), !outgoing)
    }

    if (!activeId.value && conversations.value.length) {
      activeId.value = conversations.value[0].id
    }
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
    if (status.online) {
      if (!onlineIds.value.includes(id)) onlineIds.value.push(id)
    } else {
      onlineIds.value = onlineIds.value.filter((item) => item !== id)
    }
    const conversation = conversations.value.find((item) => item.id === id)
    if (!conversation) return
    upsertMessage(
      {
        id: nextLocalId(),
        conversationId: id,
        senderId: id,
        senderName: friendName(id),
        content: `${friendName(id)} ${status.online ? '上线了' : '离线了'}`,
        type: 82,
        direction: 'in',
        status: 1,
        sendTime: Date.now(),
        renderAs: 'tip'
      },
      true
    )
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
        },
        onForceLogout: handleForceLogout,
        onPrivateMessage: handlePrivateMessage,
        onFriendStatus: handleFriendStatus,
        onGroupMessage: (data) => {
          const groupId = String(data.groupId || activeId.value)
          ensureConversation(groupId, 'group', friendName(groupId))
          upsertMessage(fromVo(data as unknown as PrivateMessageVO, groupId), true)
        },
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
    onlineIds.value = []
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
    if (conversation) conversation.unread = 0
    if (useMock && conversation?.kind === 'group' && !messages.value[id]) {
      const history = mockGroupMessages[id] || []
      messages.value = {
        ...messages.value,
        [id]: history.map((vo) => fromVo(vo, id))
      }
    }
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

  async function sendText(rawContent: string) {
    const conversation = activeConversation.value
    const content = rawContent.trim()
    if (!conversation || !content) return
    const localId = nextLocalId()
    const draft: ChatMessage = {
      id: localId,
      localId,
      conversationId: conversation.id,
      senderId: String(currentUser.value?.id || ''),
      senderName: currentUser.value?.nickName,
      content,
      type: 0,
      direction: 'out',
      status: 0,
      sendTime: Date.now(),
      renderAs: 'text'
    }
    upsertMessage(draft)

    try {
      const saved = conversation.kind === 'private'
        ? await api.message.sendPrivate({ localId, recvId: conversation.id, content, type: 0 })
        : await api.group.sendMessage({ localId, groupId: conversation.id, content, type: 0 })
      upsertMessage({
        ...draft,
        id: String(saved.id || localId),
        status: 1,
        sendTime: Number(saved.sendTime) || draft.sendTime
      })
      if (useMock && conversation.kind === 'private') mockAutoReply(conversation.id)
    } catch (error) {
      upsertMessage({ ...draft, status: 2 })
      throw error
    }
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

  /** 修改群信息：后端返回最新的群资料，同步本地群列表与会话标题。 */
  async function updateGroup(dto: Partial<GroupVO> & { id: string }) {
    const updated = await api.group.edit(dto)
    groups.value = groups.value.map((item) => (item.id === updated.id ? updated : item))
    const conversation = conversations.value.find((item) => item.id === updated.id && item.kind === 'group')
    if (conversation) {
      conversation.name = updated.showGroupName || updated.name
      conversation.pinned = Boolean(updated.isTop)
    }
    return updated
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
    isFriend,
    friendName,
    userInfo,
    rememberUsers,
    // 操作
    login,
    logout,
    restoreSession,
    connectSocket,
    disconnectSocket,
    openConversation,
    sendText,
    sendFriendRequest,
    handleFriendRequest,
    createGroup,
    loadGroupMembers,
    inviteGroupMembers,
    updateGroup,
    quitGroup,
    dissolveGroup,
    refreshFriends,
    refreshGroups,
    refreshRequests
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAppStore, import.meta.hot))
}
