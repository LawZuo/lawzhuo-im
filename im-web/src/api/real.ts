import { httpDelete, httpGet, httpPost, httpPut } from './request'
import type {
  FriendRequestVO,
  FriendVO,
  GroupMessageVO,
  GroupNewDTO,
  GroupVO,
  LoginDTO,
  LoginVO,
  PrivateMessageDTO,
  PrivateMessageVO,
  RegisterDTO,
  UserVO
} from '@/types/api'

export interface OnlineTerminalVO {
  userId: string
  terminals: number[]
}

export const realApi = {
  auth: {
    login: (dto: LoginDTO) => httpPost<LoginVO>('/api/auth/login', dto),
    register: (dto: RegisterDTO) => httpPost<string>('/api/auth/register', dto),
    refresh: (refreshToken: string) =>
      httpPut<LoginVO>('/api/auth/refreshToken', undefined, { refreshToken })
  },
  user: {
    self: () => httpGet<UserVO>('/api/user/self'),
    find: (userId: string) => httpGet<UserVO | null>(`/api/user/find/${encodeURIComponent(userId)}`),
    findByUsername: (username: string) =>
      httpGet<UserVO>(`/api/user/find/username/${encodeURIComponent(username)}`),
    search: (name: string) => httpGet<UserVO[]>('/api/user/search', { name }),
    onlineTerminals: (userIds: string[]) =>
      httpGet<OnlineTerminalVO[]>('/api/user/terminal/online', { userIds: userIds.join(',') })
  },
  friend: {
    list: (version = 0) => httpGet<FriendVO[]>('/api/friend/list', { version }),
    find: (friendId: string) =>
      httpGet<FriendVO>(`/api/friend/find/${encodeURIComponent(friendId)}`),
    requestAdd: (toUserId: string, message?: string) =>
      httpPost<unknown>('/api/friend/request/add', { toUserId, message }),
    requestHandle: (fromUserId: string, status: 1 | 2) =>
      httpPost<unknown>('/api/friend/request/handle', { fromUserId, status }),
    requestList: () => httpGet<FriendRequestVO[]>('/api/friend/request/list')
  },
  message: {
    sendPrivate: (dto: PrivateMessageDTO) => httpPost<PrivateMessageVO>('/message/private/send', dto),
    loadOffline: (minId: string | number) =>
      httpGet<PrivateMessageVO[]>('/message/private/loadOfflineMessage', { minId })
  },
  group: {
    create: (dto: GroupNewDTO) => httpPost<GroupVO>('/group/new', dto),
    list: (version = 0) => httpGet<GroupVO[]>('/group/list', { version }),
    find: (groupId: string) => httpGet<GroupVO | null>(`/group/find/${encodeURIComponent(groupId)}`),
    edit: (dto: Partial<GroupVO> & { id: string }) => httpPost<unknown>('/group/edit', dto),
    quit: (groupId: string) => httpDelete<unknown>(`/group/quit/${encodeURIComponent(groupId)}`),
    dissolve: (groupId: string) => httpDelete<unknown>(`/group/delete/${encodeURIComponent(groupId)}`),
    sendMessage: (dto: {
      localId: string
      groupId: string
      content: string
      type: number
      receipt?: boolean
      atUserIds?: string[]
    }) => httpPost<GroupMessageVO>('/group/message/send', dto)
  }
}
