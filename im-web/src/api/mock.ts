import type {
  FriendRequestVO,
  FriendVO,
  GroupInviteDTO,
  GroupMemberVO,
  GroupNewDTO,
  GroupVO,
  LoginDTO,
  LoginVO,
  PrivateMessageDTO,
  PrivateMessageVO,
  RegisterDTO,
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

export const mockApi = {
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
    requestList: (): Promise<FriendRequestVO[]> => mockDelay([...mockRequests])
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
    edit: (dto: Partial<GroupVO> & { id: string }): Promise<GroupVO> => {
      const group = mockGroups.find((item) => item.id === dto.id)
      if (group) Object.assign(group, dto)
      return mockDelay(group || (dto as GroupVO))
    },
    quit: (): Promise<unknown> => mockDelay({ success: true }),
    dissolve: (groupId: string): Promise<unknown> => {
      const index = mockGroups.findIndex((group) => group.id === groupId)
      if (index >= 0) mockGroups.splice(index, 1)
      return mockDelay({ success: true })
    },
    sendMessage: (dto: GroupMessagePayload): Promise<PrivateMessageVO> => {
      const message: PrivateMessageVO = {
        id: nextLocalId(),
        localId: dto.localId,
        sendId: mockSelf.id,
        recvId: dto.groupId,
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
