export interface R<T> {
  code: number
  message: string
  data: T
  timestamp: number
}

export interface LoginDTO {
  terminal: number
  username: string
  password: string
}

export interface LoginVO {
  accessToken: string
  accessTokenExpiresIn: number
  refreshToken: string
  refreshTokenExpiresIn: number
}

export interface RegisterDTO {
  nickName: string
  username: string
  password: string
}

export interface UploadImageVO {
  /** 原图地址 */
  originUrl: string
  /** 缩略图地址 */
  thumbUrl: string
  /** 图片宽度 */
  width?: number
  /** 图片高度 */
  height?: number
}

export type UserProfileDTO = Pick<UserVO, 'id' | 'userName' | 'nickName' | 'signature' | 'headImage' | 'headImageThumb'>

export interface UserVO {
  /** 用户 ID（字符串，避免雪花 ID 精度丢失） */
  id: string
  userName: string
  nickName: string
  sex?: number
  type?: number
  signature?: string
  headImage?: string
  headImageThumb?: string
  online?: boolean
  isBanned?: boolean
  reason?: string
}

export interface FriendVO {
  id: string
  nickName: string
  headImage?: string
  isDnd?: boolean
  isTop?: boolean
  deleted?: boolean
  version?: number
}

export interface UserOnlineVO {
  userId: string
  terminal: number
  online: boolean
}

export interface FriendDndDTO {
  friendId: string
  isDnd: boolean
}

export interface FriendTopDTO {
  friendId: string
  isTop: boolean
}

export interface FriendRequestVO {
  /** 系统消息事件码：10=好友申请（后端 SystemType.FRIEND_REQUEST） */
  code?: number
  id: string
  fromUserId: string
  toUserId: string
  message?: string
  status: number
  applyTime?: number | string
  handleTime?: number | string
  version?: number
}

export interface PrivateMessageDTO {
  localId: string
  recvId: string
  content: string
  type: number
}

export interface PrivateMessageVO {
  id?: string
  localId?: string
  seqNo?: string
  sendId: string
  recvId?: string
  content: string
  type: number
  status?: number
  sendTime: number
  deleted?: boolean
}

export interface GroupNewDTO {
  userIds: string[]
}

/** 邀请好友进群：groupId 群 id，friendIds 好友用户 id 列表（最多 50 人） */
export interface GroupInviteDTO {
  groupId: string
  friendIds: string[]
}

/** 群成员（GET /group/members/{groupId}） */
export interface GroupMemberVO {
  userId: string
  /** 群内显示昵称 */
  showNickName?: string
  /** 群内昵称备注 */
  remarkNickName?: string
  headImage?: string
  quit?: boolean
  online?: boolean
  showGroupName?: string
  remarkGroupName?: string
  version?: number
}

export interface GroupVO {
  id: string
  name: string
  ownerId?: string
  headImage?: string
  headImageThumb?: string
  notice?: string
  /** 群内显示昵称 */
  showNickName?: string
  /** 我在群内的昵称备注 */
  remarkNickName?: string
  /** 群名显示名称 */
  showGroupName?: string
  /** 我的群名备注 */
  remarkGroupName?: string
  dissolve?: boolean
  quit?: boolean
  isBanned?: boolean
  reason?: string
  isDnd?: boolean
  isTop?: boolean
  version?: number
}

export interface GroupMessageHistoryDTO {
  groupId: string
  localIds?: string[]
  seqNos?: string[]
  minSeqNo?: string
  maxSeqNo?: string
}

export interface GroupMessageVO {
  id?: string
  localId?: string
  seqNo?: string
  groupId?: string
  sendId?: string
  sendNickName?: string
  content?: string
  type?: number
  sendTime?: number
  status?: number
  receipt?: boolean
  receiptOk?: boolean
  readedCount?: number
  atUserIds?: string[]
  deleted?: boolean
}

export interface IMSendInfo<T = unknown> {
  cmd: number
  data: T
}
