import { httpDelete, httpGet, httpPost, httpPut } from './request'
import type {
  FriendDndDTO,
  FriendRequestVO,
  FriendTopDTO,
  FriendVO,
  GroupInviteDTO,
  GroupMemberVO,
  GroupMessageVO,
  GroupMessageHistoryDTO,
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

export interface OnlineTerminalVO {
  userId: string
  terminals: Array<number | 'WEB' | 'APP' | 'PC' | 'UNKNOW'>
}

export const realApi = {
  upload: {
    image: (file: File, options?: { isPermanent?: boolean; thumbSize?: number }) => {
      const formData = new FormData()
      formData.append('file', file)
      if (options?.isPermanent !== undefined) formData.append('isPermanent', String(options.isPermanent))
      if (options?.thumbSize !== undefined) formData.append('thumbSize', String(options.thumbSize))
      return httpPost<UploadImageVO>('/upload/image', formData)
    },
    file: (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      return httpPost<string>('/upload/file', formData)
    }
  },
  auth: {
    login: (dto: LoginDTO) => httpPost<LoginVO>('/api/auth/login', dto),
    register: (dto: RegisterDTO) => httpPost<string>('/api/auth/register', dto),
    refresh: (refreshToken: string) =>
      httpPut<LoginVO>('/api/auth/refreshToken', undefined, { refreshToken })
  },
  user: {
    update: (dto: UserProfileDTO) => httpPut<null>('/api/user/update', dto),
    uploadAvatar: (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      return httpPost<UploadImageVO>('/api/user/avatar', formData)
    },
    self: () => httpGet<UserVO>('/api/user/self'),
    find: (userId: string) => httpGet<UserVO | null>(`/api/user/find/${encodeURIComponent(userId)}`),
    findByUsername: (username: string) =>
      httpGet<UserVO>(`/api/user/find/username/${encodeURIComponent(username)}`),
    onlineTerminals: (userIds: string[]) =>
      httpGet<OnlineTerminalVO[]>('/api/user/terminal/online', { userIds: userIds.join(',') })
  },
  friend: {
    list: (version = 0) => httpGet<FriendVO[]>('/api/friend/list', { version }),
    online: () => httpGet<UserOnlineVO[]>('/api/friend/online'),
    find: (friendId: string) =>
      httpGet<FriendVO>(`/api/friend/find/${encodeURIComponent(friendId)}`),
    requestAdd: (toUserId: string, message?: string) =>
      httpPost<unknown>('/api/friend/request/add', { toUserId, message }),
    requestHandle: (fromUserId: string, status: 1 | 2) =>
      httpPost<unknown>('/api/friend/request/handle', { fromUserId, status }),
    requestList: () => httpGet<FriendRequestVO[]>('/api/friend/request/list'),
    delete: (friendId: string) => httpDelete<null>(`/api/friend/delete/${encodeURIComponent(friendId)}`),
    setDnd: (dto: FriendDndDTO) => httpPut<null>('/api/friend/dnd', dto),
    setTop: (dto: FriendTopDTO) => httpPut<null>('/api/friend/top', dto)
  },
  message: {
    sendPrivate: (dto: PrivateMessageDTO) => httpPost<PrivateMessageVO>('/message/private/send', dto),
    loadOffline: (minId: string | number) =>
      httpGet<PrivateMessageVO[]>('/message/private/loadOfflineMessage', { minId })
  },
  group: {
    loadOffline: (minId: string | number) =>
      httpGet<GroupMessageVO[]>('/group/message/loadOfflineMessage', { minId }),
    readed: (groupId: string, messageId?: string) => {
      const query = new URLSearchParams({ groupId })
      if (messageId !== undefined) query.set('messageId', messageId)
      return httpPut<unknown>(`/group/message/readed?${query}`)
    },
    findReadedUsers: async (groupId: string, messageId: string): Promise<string[]> =>
      (await httpGet<Array<string | number>>('/group/message/findReadedUsers', { groupId, messageId })).map(String),
    history: (dto: GroupMessageHistoryDTO) => httpPost<GroupMessageVO[]>('/group/message/history', dto),
    create: (dto: GroupNewDTO) => httpPost<GroupVO>('/group/new', dto),
    invite: (dto: GroupInviteDTO) => httpPost<unknown>('/group/invite', dto),
    list: (version = 0) => httpGet<GroupVO[]>('/group/list', { version }),
    find: (groupId: string) => httpGet<GroupVO | null>(`/group/find/${encodeURIComponent(groupId)}`),
    members: (groupId: string, version = 0) =>
      httpGet<GroupMemberVO[]>(`/group/members/${encodeURIComponent(groupId)}`, { version }),
    editName: (dto: Pick<GroupVO, 'id' | 'name'>) => httpPost<null>('/group/edit/name', dto),
    editNotice: (dto: Pick<GroupVO, 'id'> & { notice: string }) => httpPost<null>('/group/edit/notice', dto),
    // 个人群昵称、群备注与头像；群名、公告使用各自的接口。
    edit: (dto: Partial<GroupVO> & { id: string }) => httpPost<GroupVO>('/group/edit', dto),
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
