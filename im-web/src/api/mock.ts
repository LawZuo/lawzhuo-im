import type {
  FriendDndDTO,
  FriendRequestVO,
  FriendTopDTO,
  FriendVO,
  GroupInviteDTO,
  GroupMemberVO,
  GroupMessageHistoryDTO,
  GroupMessageVO,
  GroupNewDTO,
  GroupVO,
  LoginDTO,
  LoginVO,
  PrivateMessageDTO,
  PrivateMessageVO,
  RegisterDTO,
  UploadImageVO,
  UserOnlineVO,
  UserProfileDTO,
  UserVO
} from '@/types/api'
import {
  findMockFriend,
  mockDelay,
  mockFriends,
  mockGroupMemberIds,
  mockGroupMessages,
  mockGroups,
  mockOnlineIds,
  mockPrivateMessages,
  mockRequests,
  mockSelf,
  mockStranger,
  mockUserName,
  mockUserProfiles
} from '@/mock/data'
import { nextLocalId } from '@/utils/id'
import type { OnlineTerminalVO } from './real'

interface GroupMessagePayload {
  localId: string
  groupId: string
  content: string
  type: number
  receipt?: boolean
  atUserIds?: string[]
}

const stranger: UserVO = mockStranger

function groupMessages(groupId: string): GroupMessageVO[] {
  return (mockGroupMessages[groupId] || []).map((item, index) => ({
    ...item, groupId, seqNo: item.seqNo || String(index + 1), sendNickName: mockUserName(item.sendId || '')
  }))
}

const mockReadPositions = new Map<string, string>()

export const mockApi = {
  upload: {
    image: (file: File, _options?: { isPermanent?: boolean; thumbSize?: number }): Promise<UploadImageVO> =>
      new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file)
        const img = new Image()
        img.onload = () => {
          resolve({ originUrl: url, thumbUrl: url, width: img.naturalWidth, height: img.naturalHeight })
        }
        img.onerror = () => {
          URL.revokeObjectURL(url)
          reject(new Error('图片读取失败，请重试'))
        }
        img.src = url
      }),
    file: (file: File): Promise<string> => mockDelay(URL.createObjectURL(file), 180)
  },
  auth: {
    login: (dto: LoginDTO): Promise<LoginVO> =>
      mockDelay(
        {
          accessToken: `mock-access-${dto.username}-${Date.now()}`,
          accessTokenExpiresIn: 1800,
          refreshToken: `mock-refresh-${dto.username}-${Date.now()}`,
          refreshTokenExpiresIn: 604800
        },
        420
      ),
    register: (dto: RegisterDTO): Promise<string> => mockDelay(nextLocalId(), 420),
    refresh: (): Promise<LoginVO> =>
      mockDelay(
        {
          accessToken: `mock-access-${Date.now()}`,
          accessTokenExpiresIn: 1800,
          refreshToken: `mock-refresh-${Date.now()}`,
          refreshTokenExpiresIn: 604800
        },
        220
      )
  },
  user: {
    update: (dto: UserProfileDTO): Promise<null> => {
      Object.assign(mockSelf, dto)
      return mockDelay(null)
    },
    uploadAvatar: async (file: File): Promise<UploadImageVO> => {
      const image = await mockApi.upload.image(file)
      mockSelf.headImage = image.originUrl
      mockSelf.headImageThumb = image.thumbUrl
      return image
    },
    self: (): Promise<UserVO> => mockDelay(mockSelf),
    find: (userId: string): Promise<UserVO | null> => {
      if (userId === mockSelf.id) return mockDelay(mockSelf)
      if (userId === stranger.id) return mockDelay(stranger)
      const friend = findMockFriend(userId)
      return mockDelay(
        friend
          ? { id: friend.id, userName: `user_${friend.id}`, nickName: friend.nickName, online: mockOnlineIds.has(friend.id) }
          : null
      )
    },
    findByUsername: (username: string): Promise<UserVO> => {
      const key = username.trim().toLowerCase()
      const profile = mockUserProfiles.find((user) => user.userName?.toLowerCase() === key)
      if (profile) return mockDelay(profile)
      throw new Error(`账号 ${username} 不存在`)
    },
    onlineTerminals: (userIds: string[]): Promise<OnlineTerminalVO[]> =>
      mockDelay(userIds.filter((id) => mockOnlineIds.has(id)).map((userId) => ({ userId, terminals: [0, 2] })))
  },
  friend: {
    list: (): Promise<FriendVO[]> => mockDelay(mockFriends.filter((friend) => !friend.deleted)),
    online: (): Promise<UserOnlineVO[]> =>
      mockDelay(
        mockFriends
          .filter((friend) => !friend.deleted && mockOnlineIds.has(friend.id))
          .flatMap((friend) => [
            { userId: friend.id, terminal: 0, online: true },
            { userId: friend.id, terminal: 2, online: true }
          ])
      ),
    find: (friendId: string): Promise<FriendVO> => {
      const friend = findMockFriend(friendId)
      if (!friend) throw new Error('对方不是您的好友')
      return mockDelay(friend)
    },
    requestAdd: (toUserId: string, message?: string): Promise<unknown> => {
      if (toUserId === mockSelf.id) throw new Error('不允许添加自己为好友')
      if (findMockFriend(toUserId)) throw new Error('好友已存在')
      if (!mockRequests.some((item) => item.fromUserId === mockSelf.id && item.toUserId === toUserId)) {
        mockRequests.push({
          id: nextLocalId(),
          fromUserId: mockSelf.id,
          toUserId,
          message,
          status: 0,
          applyTime: Date.now()
        })
      }
      return mockDelay({ success: true })
    },
    requestHandle: (fromUserId: string, status: 1 | 2): Promise<unknown> => {
      const index = mockRequests.findIndex(
        (item) => item.fromUserId === fromUserId && item.toUserId === mockSelf.id
      )
      if (index >= 0) {
        mockRequests[index].status = status
        mockRequests.splice(index, 1)
      }
      if (status === 1 && !findMockFriend(fromUserId)) {
        mockFriends.push({
          id: fromUserId,
          nickName: mockUserName(fromUserId),
          headImage: '',
          isDnd: false,
          isTop: false,
          deleted: false,
          version: Date.now()
        })
        mockOnlineIds.add(fromUserId)
      }
      return mockDelay({ success: true })
    },
    requestList: (): Promise<FriendRequestVO[]> => mockDelay([...mockRequests]),
    delete: (friendId: string): Promise<null> => {
      const friend = findMockFriend(friendId)
      if (friend) friend.deleted = true
      mockOnlineIds.delete(friendId)
      return mockDelay(null)
    },
    setDnd: (dto: FriendDndDTO): Promise<null> => {
      const friend = findMockFriend(dto.friendId)
      if (friend) friend.isDnd = dto.isDnd
      return mockDelay(null)
    },
    setTop: (dto: FriendTopDTO): Promise<null> => {
      const friend = findMockFriend(dto.friendId)
      if (friend) friend.isTop = dto.isTop
      return mockDelay(null)
    }
  },
  message: {
    sendPrivate: (dto: PrivateMessageDTO): Promise<PrivateMessageVO> => {
      const message: PrivateMessageVO = {
        id: nextLocalId(),
        localId: dto.localId,
        sendId: mockSelf.id,
        recvId: dto.recvId,
        content: dto.content,
        type: dto.type,
        status: 1,
        sendTime: Date.now()
      }
      mockPrivateMessages.push(message)
      return mockDelay(message, 120)
    },
    loadOffline: (minId: string | number): Promise<PrivateMessageVO[]> =>
      mockDelay(
        mockPrivateMessages.filter((message) => Number(message.id) > Number(minId)),
        180
      )
  },
  group: {
    loadOffline: (minId: string | number): Promise<GroupMessageVO[]> =>
      mockDelay(Object.keys(mockGroupMessages).flatMap(groupMessages).filter((item) => BigInt(item.id!) > BigInt(minId))),
    readed: (groupId: string, messageId?: string): Promise<unknown> => {
      const list = groupMessages(groupId)
      const position = messageId || list.at(-1)?.id || '0'
      const previous = mockReadPositions.get(groupId) || '0'
      if (BigInt(position) > BigInt(previous)) mockReadPositions.set(groupId, position)
      return mockDelay(null)
    },
    findReadedUsers: (groupId: string, messageId: string): Promise<string[]> => {
      const item = groupMessages(groupId).find((item) => item.id === messageId)
      const read = BigInt(mockReadPositions.get(groupId) || '0') >= BigInt(messageId)
      return mockDelay(read && item?.sendId !== mockSelf.id ? [mockSelf.id] : [])
    },
    history: (dto: GroupMessageHistoryDTO): Promise<GroupMessageVO[]> => {
      const list = groupMessages(dto.groupId).filter((item) => {
        if (dto.localIds?.length) return Boolean(item.localId && dto.localIds.includes(item.localId))
        if (dto.seqNos?.length) return dto.seqNos.includes(item.seqNo!)
        return (!dto.minSeqNo || BigInt(item.seqNo!) >= BigInt(dto.minSeqNo))
          && (!dto.maxSeqNo || BigInt(dto.maxSeqNo) <= 0n || BigInt(item.seqNo!) <= BigInt(dto.maxSeqNo))
      })
      return mockDelay(list.slice(0, 100))
    },
    create: (dto: GroupNewDTO): Promise<GroupVO> => {
      const name = dto.userIds.map((id) => mockUserName(id)).join('、').slice(0, 32)
      const group: GroupVO = {
        id: nextLocalId(),
        name,
        ownerId: mockSelf.id,
        showGroupName: name,
        version: Date.now()
      }
      mockGroups.push(group)
      mockGroupMessages[group.id] = []
      return mockDelay(group, 320)
    },
    invite: (dto: GroupInviteDTO): Promise<unknown> =>
      mockDelay({ groupId: dto.groupId, friendIds: dto.friendIds }),
    list: (): Promise<GroupVO[]> => mockDelay([...mockGroups]),
    find: (groupId: string): Promise<GroupVO | null> =>
      mockDelay(mockGroups.find((group) => group.id === groupId) || null),
    members: (groupId: string): Promise<GroupMemberVO[]> => {
      const group = mockGroups.find((item) => item.id === groupId)
      const ids = new Set<string>([group?.ownerId || mockSelf.id, mockSelf.id])
      for (const id of mockGroupMemberIds[groupId] || []) ids.add(id)
      const members: GroupMemberVO[] = [...ids].map((id) => ({
        userId: id,
        showNickName: mockUserName(id),
        online: mockOnlineIds.has(id)
      }))
      return mockDelay(members)
    },
    editName: (dto: Pick<GroupVO, 'id' | 'name'>): Promise<null> => {
      const group = mockGroups.find((item) => item.id === dto.id)
      if (!group) throw new Error('群聊不存在')
      if (group.ownerId !== mockSelf.id) throw new Error('只有群主才能修改群名')
      if (!dto.name.trim() || dto.name.trim().length > 64) throw new Error('群名称不能为空且不能超过64个字符')
      group.name = dto.name.trim()
      group.showGroupName = group.remarkGroupName?.trim() ? group.remarkGroupName : group.name
      return mockDelay(null)
    },
    editNotice: (dto: Pick<GroupVO, 'id'> & { notice: string }): Promise<null> => {
      const group = mockGroups.find((item) => item.id === dto.id)
      if (!group) throw new Error('群聊不存在')
      if (group.ownerId !== mockSelf.id) throw new Error('只有群主才能修改群公告')
      if (dto.notice.length > 1024) throw new Error('群公告不能超过1024个字符')
      group.notice = dto.notice
      return mockDelay(null)
    },
    edit: (dto: Partial<GroupVO> & { id: string }): Promise<GroupVO> => {
      const group = mockGroups.find((item) => item.id === dto.id)
      if (group) {
        if (dto.remarkNickName !== undefined) group.remarkNickName = dto.remarkNickName
        if (dto.remarkGroupName !== undefined) group.remarkGroupName = dto.remarkGroupName
        group.showGroupName = group.remarkGroupName?.trim() ? group.remarkGroupName : group.name
      }
      return mockDelay(group || (dto as GroupVO))
    },
    quit: (): Promise<unknown> => mockDelay({ success: true }),
    dissolve: (groupId: string): Promise<unknown> => {
      const index = mockGroups.findIndex((group) => group.id === groupId)
      if (index >= 0) mockGroups.splice(index, 1)
      return mockDelay({ success: true })
    },
    sendMessage: (dto: GroupMessagePayload): Promise<GroupMessageVO> => {
      const message: GroupMessageVO = {
        id: nextLocalId(),
        localId: dto.localId,
        sendId: mockSelf.id,
        groupId: dto.groupId,
        seqNo: String((mockGroupMessages[dto.groupId]?.length || 0) + 1),
        receipt: dto.receipt,
        readedCount: 0,
        content: dto.content,
        type: dto.type,
        status: 1,
        sendTime: Date.now()
      }
      if (!mockGroupMessages[dto.groupId]) mockGroupMessages[dto.groupId] = []
      mockGroupMessages[dto.groupId].push(message)
      return mockDelay(message, 120)
    }
  }
}
