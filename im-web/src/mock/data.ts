import type { FriendRequestVO, FriendVO, GroupVO, PrivateMessageVO, UserVO } from '@/types/api'

const now = Date.now()
const minute = 60_000

export const mockSelf: UserVO = {
  userId: '1001',
  userName: 'demo',
  nickName: '林知远',
  sex: 0,
  signature: '保持热爱，奔赴山海',
  headImage: '',
  online: true
}

export const mockFriends: FriendVO[] = [
  { id: '2001', nickName: '苏晚晴', headImage: '', isDnd: false, isTop: true, deleted: false, version: 18 },
  { id: '2002', nickName: '陈屿', headImage: '', isDnd: false, isTop: false, deleted: false, version: 15 },
  { id: '2003', nickName: '周叙', headImage: '', isDnd: false, isTop: false, deleted: false, version: 12 },
  { id: '2004', nickName: '许清和', headImage: '', isDnd: false, isTop: false, deleted: false, version: 10 },
  { id: '2005', nickName: '沈砚', headImage: '', isDnd: false, isTop: false, deleted: false, version: 8 }
]

export const mockOnlineIds = new Set(['2001', '2002', '2004'])

export const mockStranger: UserVO = {
  userId: '2006',
  userName: 'luxinyao',
  nickName: '陆星遥',
  sex: 1,
  signature: '新的开始',
  headImage: '',
  online: false
}

export const mockUserProfiles: UserVO[] = [
  mockSelf,
  ...mockFriends.map((friend) => ({
    userId: friend.id,
    userName: `user_${friend.id}`,
    nickName: friend.nickName,
    headImage: friend.headImage,
    online: mockOnlineIds.has(friend.id),
    signature: '保持热爱，奔赴山海'
  })),
  mockStranger
]

export const mockGroupMemberIds: Record<string, string[]> = {
  '3001': ['1001', '2001', '2002', '2003', '2004'],
  '3002': ['1001', '2002']
}

export const mockGroups: GroupVO[] = [
  { id: '3001', name: '法务协作群', ownerId: '1001', showGroupName: '法务协作群', notice: '每周五下午同步项目进展', isTop: true, version: 7 },
  { id: '3002', name: '产品评审', ownerId: '2002', showGroupName: '产品评审', version: 4 }
]

export const mockRequests: FriendRequestVO[] = [
  {
    id: '9001',
    fromUserId: '2006',
    toUserId: '1001',
    message: '你好，我是新来的同事，想加个好友。',
    status: 0,
    applyTime: now - 42 * minute
  }
]

function text(
  id: string,
  sendId: string,
  recvId: string,
  content: string,
  minutesAgo: number,
  type = 0
): PrivateMessageVO {
  return {
    id,
    localId: id,
    sendId,
    recvId,
    content,
    type,
    status: 1,
    sendTime: now - minutesAgo * minute,
    deleted: false
  }
}

export const mockPrivateMessages: PrivateMessageVO[] = [
  text('50001', '2001', '1001', '早呀，昨天那份合同我整理好了，你看看？', 86),
  text('50002', '1001', '2001', '收到，我上午过一遍。', 84),
  text('50003', '2001', '1001', '第三页的付款节点是不是要再确认一下？', 83),
  text('50004', '1001', '2001', '对，我下午和财务核对后回复你。', 80),
  text('50005', '2001', '1001', '好，晚点见 👋', 12),

  text('51001', '2002', '1001', '晚上散步吗？', 195),
  text('51002', '1001', '2002', '几点？', 193),
  text('51003', '2002', '1001', '七点，老地方。', 190),

  text('52001', '1001', '2003', '资料发你邮箱了，有空看一下。', 1600),
  text('52002', '2003', '1001', '好的，周一给你反馈。', 1580),

  text('53001', '2004', '1001', '这个图标我换成线性风格了，你觉得呢？', 2900),
  text('53002', '1001', '2004', '挺好看的，整体更轻了。', 2880),

  text('54001', '2005', '1001', '会议纪要已经归档。', 7200)
]

export const mockGroupMessages: Record<string, PrivateMessageVO[]> = {
  '3001': [
    text('60001', '1001', '3001', '大家好，本周的评审材料我放到共享盘了。', 240),
    text('60002', '2001', '3001', '收到，我下午看。', 236),
    text('60003', '2002', '3001', '我这边有个风险点，等下同步。', 42)
  ],
  '3002': [
    text('61001', '2002', '3002', '下周二评审，记得提前占会议室。', 1300),
    text('61002', '1001', '3002', '好的。', 1290)
  ]
}

export function mockDelay<T>(value: T, ms = 220): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

export function findMockFriend(id: string): FriendVO | undefined {
  return mockFriends.find((friend) => friend.id === id)
}

export function mockUserName(id: string): string {
  if (id === mockSelf.userId) return mockSelf.nickName
  if (id === '2006') return '陆星遥'
  if (id.startsWith('3')) {
    return mockGroups.find((group) => group.id === id)?.name || '群聊'
  }
  return findMockFriend(id)?.nickName || `用户 ${id}`
}
