<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { authService, chatService, profileService } from '@/api'
import { HOME_PANEL_SWITCH_KEY, PROFILE_SYNC_KEY } from '@/constants/homePanel'
import { useLocale } from '@/composables/useLocale'
import { LOCALE_BCP47 } from '@/i18n'
import type { BillingOrder, BillingOrderType, ChatInfo, MonthUsageDetail, UserProfile } from '@/types'
import LocaleSwitcher from '@/components/shared/LocaleSwitcher.vue'
import NavIcon from '@/components/shared/NavIcon.vue'
import ReferralSection from '@/components/panels/ReferralSection.vue'

type ProfileSection = 'center' | 'orders' | 'referral' | 'community' | 'feedback' | 'notices' | 'logout'
type OrderFilter = 'all' | BillingOrderType
type FeedbackCategory = 'bug' | 'feature' | 'experience' | 'billing' | 'other'
type FeedbackTicketStatus = 'received' | 'processing' | 'done'
type NoticeCategory = 'feedback' | 'system' | 'community'
type NoticeFilter = 'all' | NoticeCategory

interface FeedbackAttachment {
  id: string
  name: string
  url: string
}

interface FeedbackMessage {
  id: string
  role: 'user' | 'support'
  /** 用户实时输入内容；种子消息可走 i18n */
  content?: string
  copyKey?: string
  images?: FeedbackAttachment[]
  createdAt: string
}

interface FeedbackTicket {
  id: string
  category: FeedbackCategory
  title: string
  content: string
  contact: string
  attachments: FeedbackAttachment[]
  status: FeedbackTicketStatus
  createdAt: string
  read: boolean
  messages: FeedbackMessage[]
}

interface NoticeItem {
  id: string
  category: NoticeCategory
  /** i18n：`profile.noticeItems.{copyKey}.title/body` */
  copyKey?: string
  title?: string
  body?: string
  read: boolean
  createdAt: string
  ticketId?: string
  ticketStatus?: FeedbackTicketStatus
  actor?: string
}

/** 个人中心面板 — 左侧功能列表 + 右侧内容区 */
const { t } = useI18n()
const { locale } = useLocale()
const router = useRouter()
const switchPanel = inject(HOME_PANEL_SWITCH_KEY, null)
const syncProfile = inject(PROFILE_SYNC_KEY, null)

const loading = ref(true)
const profile = ref<UserProfile | null>(null)
const editName = ref('')
const nameEditing = ref(false)
const nameSaving = ref(false)
const avatarSaving = ref(false)
const profileSavedTip = ref('')
const avatarFileRef = ref<HTMLInputElement | null>(null)
const nameInputRef = ref<HTMLInputElement | null>(null)
/** 昵称权重上限：汉字计 2，英文/数字计 1 ⇒ 最多约 10 个汉字或 20 个英文 */
const NAME_UNIT_MAX = 20

function charNameWeight(ch: string) {
  const code = ch.codePointAt(0) ?? 0
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0xff00 && code <= 0xffef)
  ) {
    return 2
  }
  return 1
}

function nameUnitLength(value: string) {
  let total = 0
  for (const ch of value) total += charNameWeight(ch)
  return total
}

function clipNameByUnits(value: string, max = NAME_UNIT_MAX) {
  let total = 0
  let out = ''
  for (const ch of value) {
    const w = charNameWeight(ch)
    if (total + w > max) break
    out += ch
    total += w
  }
  return out
}

const nameUnitCount = computed(() => nameUnitLength(editName.value.trim()))
const chat = ref<ChatInfo | null>(null)
const orders = ref<BillingOrder[]>([])
const orderFilter = ref<OrderFilter>('all')
const activeSection = ref<ProfileSection>('center')
const usageMonths = ref<string[]>([])
const usageMonthIndex = ref(0)
const monthUsage = ref<MonthUsageDetail | null>(null)
const usageLoading = ref(false)
const hoverUsageDay = ref<number | null>(null)

const feedbackCategory = ref<FeedbackCategory>('bug')
const feedbackTitle = ref('')
const feedbackText = ref('')
const feedbackContact = ref('')
const feedbackAttachments = ref<FeedbackAttachment[]>([])
const feedbackSubmitting = ref(false)
const feedbackSentId = ref('')
const feedbackFileRef = ref<HTMLInputElement | null>(null)
const feedbackTickets = ref<FeedbackTicket[]>([
  {
    id: 'FB-260901',
    category: 'feature',
    title: '',
    content: '',
    contact: '',
    attachments: [],
    status: 'done',
    createdAt: '2026-09-18T15:20:00',
    read: true,
    messages: [
      {
        id: 'm_901_1',
        role: 'user',
        copyKey: 'FB-260901_u1',
        createdAt: '2026-09-18T15:20:00',
      },
      {
        id: 'm_901_2',
        role: 'support',
        copyKey: 'FB-260901_s1',
        createdAt: '2026-09-19T10:08:00',
      },
      {
        id: 'm_901_3',
        role: 'user',
        copyKey: 'FB-260901_u2',
        createdAt: '2026-09-19T14:30:00',
      },
      {
        id: 'm_901_4',
        role: 'support',
        copyKey: 'FB-260901_s2',
        createdAt: '2026-09-20T09:15:00',
      },
    ],
  },
  {
    id: 'FB-260928',
    category: 'bug',
    title: '',
    content: '',
    contact: '',
    attachments: [],
    status: 'processing',
    createdAt: '2026-09-28T10:05:00',
    read: false,
    messages: [
      {
        id: 'm_928_1',
        role: 'user',
        copyKey: 'FB-260928_u1',
        createdAt: '2026-09-28T10:05:00',
        images: [
          {
            id: 'img_928_1',
            name: 'freeze.png',
            url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=720&q=80',
          },
        ],
      },
      {
        id: 'm_928_2',
        role: 'support',
        copyKey: 'FB-260928_s1',
        createdAt: '2026-09-28T16:40:00',
      },
    ],
  },
])

const activeTicketId = ref<string | null>(null)
const replyDraft = ref('')
const replyImages = ref<FeedbackAttachment[]>([])
const replySending = ref(false)
const threadScrollRef = ref<HTMLElement | null>(null)
const replyFileRef = ref<HTMLInputElement | null>(null)
const REPLY_IMAGE_MAX = 3

/** 系统 / 社区通知（反馈类由 feedbackTickets 派生） */
const staticNotices = ref<NoticeItem[]>([
  {
    id: 'sys_points',
    category: 'system',
    copyKey: 'pointsGrant',
    read: false,
    createdAt: '2026-10-08T09:00:00',
  },
  {
    id: 'sys_maintenance',
    category: 'system',
    copyKey: 'maintenance',
    read: false,
    createdAt: '2026-10-06T20:30:00',
  },
  {
    id: 'sys_terms',
    category: 'system',
    copyKey: 'termsUpdate',
    read: true,
    createdAt: '2026-09-25T12:00:00',
  },
  {
    id: 'comm_like',
    category: 'community',
    copyKey: 'postLiked',
    actor: '@光影小满',
    read: false,
    createdAt: '2026-10-07T18:22:00',
  },
  {
    id: 'comm_comment',
    category: 'community',
    copyKey: 'postCommented',
    actor: '@分镜阿凯',
    read: true,
    createdAt: '2026-10-04T11:10:00',
  },
])

const noticeFilter = ref<NoticeFilter>('all')

const FEEDBACK_TITLE_MAX = 60
const FEEDBACK_CONTENT_MAX = 500
const FEEDBACK_CONTENT_MIN = 10
const FEEDBACK_ATTACH_MAX = 3

const orderFilterTabs: { id: OrderFilter; labelKey: string }[] = [
  { id: 'all', labelKey: 'profile.orderFilter.all' },
  { id: 'recharge', labelKey: 'profile.orderFilter.recharge' },
  { id: 'consume', labelKey: 'profile.orderFilter.consume' },
]

const noticeFilterTabs: { id: NoticeFilter; labelKey: string }[] = [
  { id: 'all', labelKey: 'profile.noticeFilter.all' },
  { id: 'feedback', labelKey: 'profile.noticeFilter.feedback' },
  { id: 'system', labelKey: 'profile.noticeFilter.system' },
  { id: 'community', labelKey: 'profile.noticeFilter.community' },
]

const feedbackCategories: FeedbackCategory[] = ['bug', 'feature', 'experience', 'billing', 'other']

const menuItems: { id: ProfileSection; labelKey: string; danger?: boolean }[] = [
  { id: 'center', labelKey: 'profile.menu.center' },
  { id: 'orders', labelKey: 'profile.menu.orders' },
  { id: 'referral', labelKey: 'profile.menu.referral' },
  { id: 'community', labelKey: 'profile.menu.community' },
  { id: 'feedback', labelKey: 'profile.menu.feedback' },
  { id: 'notices', labelKey: 'profile.menu.notices' },
  { id: 'logout', labelKey: 'profile.menu.logout', danger: true },
]

onMounted(async () => {
  const [p, c, o, months] = await Promise.all([
    profileService.getProfile(),
    chatService.getChatInfo(),
    profileService.getBillingOrders(),
    profileService.getUsageMonths(),
  ])
  profile.value = p
  editName.value = p.name
  chat.value = c
  orders.value = o
  usageMonths.value = months
  usageMonthIndex.value = Math.max(0, months.length - 1)
  loading.value = false
  if (months.length) await loadMonthUsage(months[usageMonthIndex.value])
})

async function loadMonthUsage(month: string) {
  usageLoading.value = true
  hoverUsageDay.value = null
  try {
    monthUsage.value = await profileService.getMonthUsage(month)
  } finally {
    usageLoading.value = false
  }
}

async function shiftUsageMonth(delta: number) {
  const next = usageMonthIndex.value + delta
  if (next < 0 || next >= usageMonths.value.length) return
  usageMonthIndex.value = next
  await loadMonthUsage(usageMonths.value[next])
}

const canPrevUsageMonth = computed(() => usageMonthIndex.value > 0)
const canNextUsageMonth = computed(() => usageMonthIndex.value < usageMonths.value.length - 1)

const usageMonthLabel = computed(() => {
  const key = usageMonths.value[usageMonthIndex.value]
  if (!key) return ''
  const [y, m] = key.split('-').map(Number)
  const tag = LOCALE_BCP47[locale.value] ?? 'zh-CN'
  return new Date(y, m - 1, 1).toLocaleDateString(tag, { year: 'numeric', month: 'long' })
})

const usageDayMax = computed(() => {
  const days = monthUsage.value?.days ?? []
  return Math.max(1, ...days.map((d) => d.points))
})

const usageChartDays = computed(() => monthUsage.value?.days ?? [])

function usageBarHeight(points: number) {
  if (points <= 0) return 0
  return Math.max(6, Math.round((points / usageDayMax.value) * 100))
}

async function applyProfilePatch(patch: Partial<Pick<UserProfile, 'name' | 'avatar'>>) {
  const next = await profileService.updateProfile(patch)
  profile.value = next
  editName.value = next.name
  syncProfile?.(next)
  profileSavedTip.value = t('profile.profileSaved')
  window.setTimeout(() => {
    if (profileSavedTip.value === t('profile.profileSaved')) profileSavedTip.value = ''
  }, 1800)
}

watch(editName, (value) => {
  const clipped = clipNameByUnits(value)
  if (clipped !== value) editName.value = clipped
})

async function startEditName() {
  if (!profile.value || nameSaving.value) return
  editName.value = profile.value.name
  nameEditing.value = true
  await nextTick()
  nameInputRef.value?.focus()
  nameInputRef.value?.select()
}

function cancelEditName() {
  if (!profile.value) return
  editName.value = profile.value.name
  nameEditing.value = false
}

async function saveDisplayName() {
  if (!profile.value || nameSaving.value || !nameEditing.value) return
  const next = clipNameByUnits(editName.value.trim())
  if (!next) {
    editName.value = profile.value.name
    nameEditing.value = false
    return
  }
  if (next === profile.value.name) {
    nameEditing.value = false
    return
  }
  nameSaving.value = true
  try {
    await applyProfilePatch({ name: next })
    nameEditing.value = false
  } finally {
    nameSaving.value = false
  }
}

function openAvatarPicker() {
  if (avatarSaving.value) return
  avatarFileRef.value?.click()
}

async function onAvatarFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !file.type.startsWith('image/') || !profile.value) return
  avatarSaving.value = true
  try {
    const dataUrl = await readFileAsDataUrl(file)
    await applyProfilePatch({ avatar: dataUrl })
  } finally {
    avatarSaving.value = false
  }
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const sectionTitle = computed(() => {
  const hit = menuItems.find((m) => m.id === activeSection.value)
  return hit ? t(hit.labelKey) : ''
})

const orderCounts = computed(() => {
  let recharge = 0
  let consume = 0
  for (const o of orders.value) {
    if (o.type === 'recharge') recharge += 1
    else consume += 1
  }
  return { all: orders.value.length, recharge, consume }
})

const filteredOrders = computed(() => {
  if (orderFilter.value === 'all') return orders.value
  return orders.value.filter((o) => o.type === orderFilter.value)
})

const feedbackTitleLen = computed(() => feedbackTitle.value.trim().length)
const feedbackContentLen = computed(() => feedbackText.value.trim().length)
const feedbackCanSubmit = computed(
  () =>
    feedbackTitleLen.value > 0 &&
    feedbackContentLen.value >= FEEDBACK_CONTENT_MIN &&
    !feedbackSubmitting.value,
)

const feedbackNotices = computed<NoticeItem[]>(() =>
  feedbackTickets.value.map((ticket) => ({
    id: `fb_${ticket.id}`,
    category: 'feedback' as const,
    title: ticketTitle(ticket),
    body: t('profile.notices.feedbackBody', {
      id: ticket.id,
      status: t(`profile.feedbackStatus.${ticket.status}`),
    }),
    read: ticket.read,
    createdAt: ticket.createdAt,
    ticketId: ticket.id,
    ticketStatus: ticket.status,
  })),
)

const allNotices = computed(() =>
  [...feedbackNotices.value, ...staticNotices.value].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  ),
)

const noticeCounts = computed(() => {
  const counts = { all: allNotices.value.length, feedback: 0, system: 0, community: 0 }
  for (const n of allNotices.value) counts[n.category] += 1
  return counts
})

const filteredNotices = computed(() => {
  if (noticeFilter.value === 'all') return allNotices.value
  return allNotices.value.filter((n) => n.category === noticeFilter.value)
})

const unreadNoticeCount = computed(() => allNotices.value.filter((n) => !n.read).length)

const logoutConfirmOpen = ref(false)

function selectSection(id: ProfileSection) {
  if (id === 'logout') {
    logoutConfirmOpen.value = true
    return
  }
  activeSection.value = id
}

function closeLogoutConfirm() {
  logoutConfirmOpen.value = false
}

function confirmLogout() {
  logoutConfirmOpen.value = false
  onLogout()
}

function filterCount(id: OrderFilter) {
  return orderCounts.value[id]
}

function noticeFilterCount(id: NoticeFilter) {
  return noticeCounts.value[id]
}

function onLogout() {
  authService.logout()
  router.push({ name: 'login' })
}

function resetFeedbackForm() {
  feedbackCategory.value = 'bug'
  feedbackTitle.value = ''
  feedbackText.value = ''
  feedbackContact.value = ''
  revokeFeedbackAttachments()
  feedbackAttachments.value = []
  feedbackSentId.value = ''
  if (feedbackFileRef.value) feedbackFileRef.value.value = ''
}

function revokeFeedbackAttachments() {
  for (const file of feedbackAttachments.value) URL.revokeObjectURL(file.url)
}

function openFeedbackFilePicker() {
  feedbackFileRef.value?.click()
}

function onFeedbackFilesChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  const room = FEEDBACK_ATTACH_MAX - feedbackAttachments.value.length
  for (const file of files.slice(0, room)) {
    if (!file.type.startsWith('image/')) continue
    feedbackAttachments.value.push({
      id: `${Date.now()}_${file.name}`,
      name: file.name,
      url: URL.createObjectURL(file),
    })
  }
  input.value = ''
}

function removeFeedbackAttachment(id: string) {
  const hit = feedbackAttachments.value.find((f) => f.id === id)
  if (hit) URL.revokeObjectURL(hit.url)
  feedbackAttachments.value = feedbackAttachments.value.filter((f) => f.id !== id)
}

async function submitFeedback() {
  if (!feedbackCanSubmit.value) return
  feedbackSubmitting.value = true
  await new Promise((r) => setTimeout(r, 450))
  const ticketId = `FB-${Date.now().toString().slice(-6)}`
  const now = new Date().toISOString()
  const title = feedbackTitle.value.trim()
  const content = feedbackText.value.trim()
  feedbackTickets.value.unshift({
    id: ticketId,
    category: feedbackCategory.value,
    title,
    content,
    contact: feedbackContact.value.trim(),
    attachments: feedbackAttachments.value.map((f) => ({ ...f })),
    status: 'received',
    createdAt: now,
    read: false,
    messages: [
      {
        id: `m_${ticketId}_1`,
        role: 'user',
        content: `${title}\n\n${content}`,
        createdAt: now,
      },
    ],
  })
  feedbackAttachments.value = []
  feedbackTitle.value = ''
  feedbackText.value = ''
  feedbackContact.value = ''
  feedbackSentId.value = ticketId
  feedbackSubmitting.value = false
}

function ticketTitle(ticket: FeedbackTicket) {
  if (ticket.title) return ticket.title
  return t(`profile.feedbackSeed.${ticket.id}`)
}

const activeTicket = computed(() => {
  if (!activeTicketId.value) return null
  return feedbackTickets.value.find((x) => x.id === activeTicketId.value) ?? null
})

function messageText(msg: FeedbackMessage) {
  if (msg.content) return msg.content
  if (msg.copyKey) return t(`profile.feedbackThread.${msg.copyKey}`)
  return ''
}

async function scrollThreadToBottom() {
  await nextTick()
  const el = threadScrollRef.value
  if (el) el.scrollTop = el.scrollHeight
}

function revokeReplyImages() {
  for (const file of replyImages.value) {
    if (file.url.startsWith('blob:')) URL.revokeObjectURL(file.url)
  }
}

function clearReplyComposer() {
  replyDraft.value = ''
  revokeReplyImages()
  replyImages.value = []
  if (replyFileRef.value) replyFileRef.value.value = ''
}

function openFeedbackThread(ticketId: string) {
  const ticket = feedbackTickets.value.find((x) => x.id === ticketId)
  if (!ticket) return
  ticket.read = true
  activeTicketId.value = ticketId
  clearReplyComposer()
  void scrollThreadToBottom()
}

function closeFeedbackThread() {
  activeTicketId.value = null
  clearReplyComposer()
  replySending.value = false
}

function onNoticeClick(notice: NoticeItem) {
  if (notice.category === 'feedback' && notice.ticketId) {
    openFeedbackThread(notice.ticketId)
    return
  }
  markNoticeRead(notice)
}

function openReplyFilePicker() {
  replyFileRef.value?.click()
}

function onReplyFilesChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  const room = REPLY_IMAGE_MAX - replyImages.value.length
  for (const file of files.slice(0, room)) {
    if (!file.type.startsWith('image/')) continue
    replyImages.value.push({
      id: `${Date.now()}_${file.name}`,
      name: file.name,
      url: URL.createObjectURL(file),
    })
  }
  input.value = ''
}

function removeReplyImage(id: string) {
  const hit = replyImages.value.find((f) => f.id === id)
  if (hit?.url.startsWith('blob:')) URL.revokeObjectURL(hit.url)
  replyImages.value = replyImages.value.filter((f) => f.id !== id)
}

const canSendReply = computed(
  () =>
    (!!replyDraft.value.trim() || replyImages.value.length > 0) && !replySending.value,
)

async function sendFeedbackReply() {
  const ticket = activeTicket.value
  const text = replyDraft.value.trim()
  if (!ticket || !canSendReply.value) return
  replySending.value = true
  const images = replyImages.value.map((f) => ({ ...f }))
  ticket.messages.push({
    id: `m_${ticket.id}_${Date.now()}`,
    role: 'user',
    content: text || undefined,
    images: images.length ? images : undefined,
    createdAt: new Date().toISOString(),
  })
  ticket.read = true
  if (ticket.status === 'done') ticket.status = 'processing'
  replyDraft.value = ''
  replyImages.value = []
  if (replyFileRef.value) replyFileRef.value.value = ''
  await scrollThreadToBottom()
  await new Promise((r) => setTimeout(r, 700))
  ticket.messages.push({
    id: `m_${ticket.id}_auto_${Date.now()}`,
    role: 'support',
    content: t('profile.feedbackReplyAuto'),
    createdAt: new Date().toISOString(),
  })
  replySending.value = false
  await scrollThreadToBottom()
}

function noticeTitle(notice: NoticeItem) {
  if (notice.title) return notice.title
  if (notice.copyKey) return t(`profile.noticeItems.${notice.copyKey}.title`)
  return ''
}

function noticeBody(notice: NoticeItem) {
  if (notice.body) return notice.body
  if (notice.copyKey) {
    return t(`profile.noticeItems.${notice.copyKey}.body`, { actor: notice.actor ?? '' })
  }
  return ''
}

function markNoticeRead(notice: NoticeItem) {
  if (notice.category === 'feedback' && notice.ticketId) {
    const ticket = feedbackTickets.value.find((x) => x.id === notice.ticketId)
    if (ticket) ticket.read = true
    return
  }
  const hit = staticNotices.value.find((x) => x.id === notice.id)
  if (hit) hit.read = true
}

function markAllNoticesRead() {
  for (const ticket of feedbackTickets.value) ticket.read = true
  for (const n of staticNotices.value) n.read = true
}

function openCreatorCommunity() {
  switchPanel?.('community')
}

function openFeedbackFromNotice() {
  activeSection.value = 'feedback'
}

onBeforeUnmount(() => {
  revokeFeedbackAttachments()
  revokeReplyImages()
})

function orderTitle(order: BillingOrder) {
  return t(`profile.orderItems.${order.titleKey}`)
}

function formatOrderTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const tag = LOCALE_BCP47[locale.value] ?? 'zh-CN'
  return d.toLocaleString(tag, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatPoints(points: number) {
  const sign = points > 0 ? '+' : ''
  return `${sign}${points.toLocaleString(LOCALE_BCP47[locale.value] ?? 'zh-CN')}`
}

function formatAmount(amount: number | null) {
  if (amount == null) return '—'
  return t('profile.orderAmount', { value: amount })
}
</script>

<template>
  <div v-if="!loading && profile" class="profile-layout">
    <!-- 左侧功能列表 -->
    <aside class="profile-menu" :aria-label="t('navTitle.profile')">
      <nav class="profile-menu-nav">
        <button
          v-for="item in menuItems"
          :key="item.id"
          type="button"
          class="profile-menu-item"
          :class="{ active: activeSection === item.id, danger: item.danger }"
          @click="selectSection(item.id)"
        >
          <span>{{ t(item.labelKey) }}</span>
          <span
            v-if="item.id === 'notices' && unreadNoticeCount > 0"
            class="profile-menu-badge"
          >
            {{ unreadNoticeCount > 99 ? '99+' : unreadNoticeCount }}
          </span>
        </button>
      </nav>
    </aside>

    <!-- 右侧内容区 -->
    <div class="profile-content">
      <header class="profile-content-header">
        <h2 class="profile-content-title">{{ sectionTitle }}</h2>
      </header>

      <!-- 个人中心：资料 + 用量 + 语言 -->
      <div v-if="activeSection === 'center'" class="profile-section">
        <div class="profile-identity">
          <button
            type="button"
            class="profile-avatar-btn"
            :disabled="avatarSaving"
            :aria-label="t('profile.changeAvatar')"
            :title="t('profile.changeAvatar')"
            @click="openAvatarPicker"
          >
            <img :src="profile.avatar" :alt="t('profile.avatarAlt')" />
            <span class="profile-avatar-mask">
              <NavIcon name="cameraLens" />
              <span>{{ avatarSaving ? t('profile.avatarUploading') : t('profile.changeAvatar') }}</span>
            </span>
          </button>
          <input
            ref="avatarFileRef"
            type="file"
            accept="image/*"
            class="feedback-file-input"
            @change="onAvatarFileChange"
          />
          <div class="profile-identity-meta">
            <div class="profile-name-row">
              <template v-if="nameEditing">
                <input
                  id="profile-display-name"
                  ref="nameInputRef"
                  v-model="editName"
                  class="feedback-text-input profile-name-input"
                  type="text"
                  :disabled="nameSaving"
                  :placeholder="t('profile.displayNamePlaceholder')"
                  :aria-label="t('profile.displayName')"
                  @keydown.enter.prevent="saveDisplayName"
                  @keydown.esc.prevent="cancelEditName"
                  @blur="saveDisplayName"
                />
                <span class="feedback-count">{{ nameUnitCount }}/{{ NAME_UNIT_MAX }}</span>
              </template>
              <template v-else>
                <h3 class="profile-name">{{ profile.name }}</h3>
                <button
                  type="button"
                  class="profile-name-edit-btn"
                  :aria-label="t('profile.editName')"
                  :title="t('profile.editName')"
                  @click="startEditName"
                >
                  <NavIcon name="pencil" />
                </button>
              </template>
            </div>
            <p v-if="nameEditing" class="profile-name-hint">{{ t('profile.nameLimitHint') }}</p>
            <p class="profile-id">ID: {{ profile.id }}</p>
            <div class="pro-badge">{{ profile.badge }}</div>
            <p v-if="profileSavedTip" class="profile-saved-tip">{{ profileSavedTip }}</p>
          </div>
        </div>

        <div class="widget usage-widget">
          <div class="usage-head">
            <h4>{{ t('profile.monthlyUsage') }}</h4>
            <div class="usage-month-switch">
              <button
                type="button"
                class="usage-month-btn"
                :disabled="!canPrevUsageMonth || usageLoading"
                :aria-label="t('profile.usagePrevMonth')"
                @click="shiftUsageMonth(-1)"
              >
                <NavIcon name="chevronLeft" />
              </button>
              <span class="usage-month-label">{{ usageMonthLabel }}</span>
              <button
                type="button"
                class="usage-month-btn"
                :disabled="!canNextUsageMonth || usageLoading"
                :aria-label="t('profile.usageNextMonth')"
                @click="shiftUsageMonth(1)"
              >
                <NavIcon name="chevronRight" />
              </button>
            </div>
          </div>

          <div v-if="monthUsage" class="usage-summary">
            <strong>
              {{ monthUsage.used.toLocaleString() }}
              <span>/ {{ monthUsage.total.toLocaleString() }}</span>
            </strong>
            <span>{{ t('profile.usagePointsUnit') }}</span>
          </div>

          <div class="usage-chart" :class="{ loading: usageLoading }" role="img" :aria-label="t('profile.dailyUsageChart')">
            <div
              v-for="item in usageChartDays"
              :key="item.day"
              class="usage-bar-col"
              @mouseenter="hoverUsageDay = item.day"
              @mouseleave="hoverUsageDay = null"
              @focus="hoverUsageDay = item.day"
              @blur="hoverUsageDay = null"
              tabindex="0"
            >
              <div class="usage-bar-track">
                <div
                  class="usage-bar"
                  :class="{ empty: item.points <= 0, active: hoverUsageDay === item.day }"
                  :style="{ height: `${usageBarHeight(item.points)}%` }"
                />
              </div>
              <span class="usage-bar-label">{{ item.day }}</span>
              <span v-if="hoverUsageDay === item.day" class="usage-bar-tip">
                {{ t('profile.usageDayTip', { day: item.day, points: item.points }) }}
              </span>
            </div>
          </div>

        </div>

        <div class="widget">
          <h4>{{ t('profile.language') }}</h4>
          <p class="widget-desc">{{ t('profile.languageDesc') }}</p>
          <LocaleSwitcher />
        </div>
      </div>

      <!-- 订单记录：充值 / 消费列表 -->
      <div v-else-if="activeSection === 'orders'" class="profile-section">
        <div class="order-filter-tabs" role="tablist" :aria-label="t('profile.menu.orders')">
          <button
            v-for="tab in orderFilterTabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="order-filter-tab"
            :class="{ active: orderFilter === tab.id }"
            :aria-selected="orderFilter === tab.id"
            @click="orderFilter = tab.id"
          >
            {{ t(tab.labelKey) }}
            <span class="order-filter-count">{{ filterCount(tab.id) }}</span>
          </button>
        </div>

        <div v-if="filteredOrders.length" class="order-list" role="list">
          <article
            v-for="order in filteredOrders"
            :key="order.id"
            class="order-row"
            role="listitem"
          >
            <div class="order-main">
              <div class="order-title-row">
                <span class="order-title">{{ orderTitle(order) }}</span>
                <span class="order-type" :class="order.type">
                  {{ t(`profile.orderType.${order.type}`) }}
                </span>
              </div>
              <p class="order-meta">
                <span>{{ formatOrderTime(order.createdAt) }}</span>
                <span class="order-id">{{ order.id }}</span>
              </p>
            </div>
            <div class="order-aside">
              <span class="order-points" :class="{ plus: order.points > 0, minus: order.points < 0 }">
                {{ formatPoints(order.points) }}
                <small>{{ t('profile.orderPointsUnit') }}</small>
              </span>
              <span class="order-amount">{{ formatAmount(order.amount) }}</span>
              <span class="order-status" :class="order.status">
                {{ t(`profile.orderStatus.${order.status}`) }}
              </span>
            </div>
          </article>
        </div>
        <p v-else class="profile-empty-hint">
          {{ orders.length ? t('profile.ordersFilterEmpty') : t('profile.ordersEmpty') }}
        </p>
      </div>

      <!-- 推广中心：邀请 / 推广积分 / 兑换提现 -->
      <ReferralSection v-else-if="activeSection === 'referral'" />

      <!-- 交流社区：交流群 + 创作者社区入口 -->
      <div v-else-if="activeSection === 'community'" class="profile-section community-section">
        <div v-if="chat" class="widget profile-chat-card">
          <h4>{{ chat.title }}</h4>
          <p class="widget-desc chat-desc-pre">{{ chat.description }}</p>
          <img :src="chat.qrCodeUrl" width="160" height="160" :alt="t('chat.qrAlt')" />
          <p class="widget-desc">{{ chat.hint }}</p>
        </div>

        <button type="button" class="profile-link-btn" @click="openCreatorCommunity">
          {{ t('profile.openCommunity') }}
        </button>
      </div>

      <!-- 意见反馈 -->
      <div v-else-if="activeSection === 'feedback'" class="profile-section feedback-panel">
        <p class="feedback-intro">{{ t('profile.feedbackIntro') }}</p>

        <div v-if="feedbackSentId" class="widget feedback-success">
          <h4>{{ t('profile.feedbackThanks') }}</h4>
          <p class="widget-desc">
            {{ t('profile.feedbackTicketHint', { id: feedbackSentId }) }}
          </p>
          <button type="button" class="profile-link-btn" @click="feedbackSentId = ''">
            {{ t('profile.feedbackContinue') }}
          </button>
        </div>

        <form v-else class="widget feedback-form" @submit.prevent="submitFeedback">
          <div class="feedback-field">
            <label class="feedback-label">{{ t('profile.feedbackCategory') }}</label>
            <div class="feedback-chips" role="radiogroup">
              <button
                v-for="cat in feedbackCategories"
                :key="cat"
                type="button"
                class="feedback-chip"
                :class="{ active: feedbackCategory === cat }"
                role="radio"
                :aria-checked="feedbackCategory === cat"
                @click="feedbackCategory = cat"
              >
                {{ t(`profile.feedbackCategories.${cat}`) }}
              </button>
            </div>
          </div>

          <div class="feedback-field">
            <div class="feedback-label-row">
              <label class="feedback-label" for="feedback-title">{{ t('profile.feedbackTitle') }}</label>
              <span class="feedback-count">{{ feedbackTitleLen }}/{{ FEEDBACK_TITLE_MAX }}</span>
            </div>
            <input
              id="feedback-title"
              v-model="feedbackTitle"
              class="feedback-text-input"
              type="text"
              :maxlength="FEEDBACK_TITLE_MAX"
              :placeholder="t('profile.feedbackTitlePlaceholder')"
            />
          </div>

          <div class="feedback-field feedback-field-content">
            <div class="feedback-label-row">
              <label class="feedback-label" for="feedback-content">
                {{ t('profile.feedbackContent') }}
              </label>
              <span class="feedback-count">
                {{ feedbackContentLen }}/{{ FEEDBACK_CONTENT_MAX }}
                · {{ feedbackAttachments.length }}/{{ FEEDBACK_ATTACH_MAX }}
              </span>
            </div>
            <div class="feedback-content-composer">
              <textarea
                id="feedback-content"
                v-model="feedbackText"
                class="feedback-input"
                rows="8"
                :maxlength="FEEDBACK_CONTENT_MAX"
                :placeholder="t('profile.feedbackPlaceholder')"
              />
              <button
                type="button"
                class="feedback-reply-image-btn"
                :disabled="feedbackAttachments.length >= FEEDBACK_ATTACH_MAX"
                :aria-label="t('profile.feedbackAttachAdd')"
                :title="t('profile.feedbackAttachAdd')"
                @click="openFeedbackFilePicker"
              >
                <NavIcon name="plus" />
              </button>
              <input
                ref="feedbackFileRef"
                type="file"
                accept="image/*"
                multiple
                class="feedback-file-input"
                @change="onFeedbackFilesChange"
              />
            </div>
            <div v-if="feedbackAttachments.length" class="feedback-thumbs">
              <div v-for="file in feedbackAttachments" :key="file.id" class="feedback-thumb">
                <img :src="file.url" :alt="file.name" />
                <button
                  type="button"
                  class="feedback-thumb-remove"
                  :aria-label="t('profile.feedbackAttachRemove')"
                  @click="removeFeedbackAttachment(file.id)"
                >
                  ×
                </button>
              </div>
            </div>
            <p class="feedback-hint">
              {{ t('profile.feedbackContentHint', { min: FEEDBACK_CONTENT_MIN }) }}
              · {{ t('profile.feedbackAttachHint') }}
            </p>
          </div>

          <div class="feedback-field">
            <label class="feedback-label" for="feedback-contact">
              {{ t('profile.feedbackContact') }}
              <span class="feedback-optional">{{ t('profile.feedbackOptional') }}</span>
            </label>
            <input
              id="feedback-contact"
              v-model="feedbackContact"
              class="feedback-text-input"
              type="text"
              :placeholder="t('profile.feedbackContactPlaceholder')"
            />
          </div>

          <div class="profile-feedback-actions">
            <button type="submit" class="profile-primary-btn" :disabled="!feedbackCanSubmit">
              {{ feedbackSubmitting ? t('profile.feedbackSubmitting') : t('profile.feedbackSubmit') }}
            </button>
            <button type="button" class="profile-link-btn" @click="resetFeedbackForm">
              {{ t('profile.feedbackReset') }}
            </button>
          </div>
        </form>
      </div>

      <!-- 通知：反馈 / 系统 / 社区 -->
      <div v-else-if="activeSection === 'notices'" class="profile-section">
        <p class="feedback-intro">{{ t('profile.noticesIntro') }}</p>

        <div class="notice-toolbar">
          <div class="order-filter-tabs" role="tablist" :aria-label="t('profile.menu.notices')">
            <button
              v-for="tab in noticeFilterTabs"
              :key="tab.id"
              type="button"
              role="tab"
              class="order-filter-tab"
              :class="{ active: noticeFilter === tab.id }"
              :aria-selected="noticeFilter === tab.id"
              @click="noticeFilter = tab.id"
            >
              {{ t(tab.labelKey) }}
              <span class="order-filter-count">{{ noticeFilterCount(tab.id) }}</span>
            </button>
          </div>
          <button
            type="button"
            class="profile-link-btn"
            :disabled="unreadNoticeCount === 0"
            @click="markAllNoticesRead"
          >
            {{ t('profile.noticesMarkAll') }}
          </button>
        </div>

        <div v-if="filteredNotices.length" class="notice-list" role="list">
          <article
            v-for="notice in filteredNotices"
            :key="notice.id"
            class="notice-row"
            :class="[
              notice.category,
              { unread: !notice.read, clickable: notice.category === 'feedback' },
            ]"
            role="listitem"
            tabindex="0"
            @click="onNoticeClick(notice)"
            @keydown.enter="onNoticeClick(notice)"
          >
            <div class="notice-main">
              <div class="notice-title-row">
                <span class="notice-category-tag" :class="notice.category">
                  {{ t(`profile.noticeFilter.${notice.category}`) }}
                </span>
                <span v-if="!notice.read" class="notice-dot" :aria-label="t('profile.noticesUnread')" />
                <span class="notice-title">{{ noticeTitle(notice) }}</span>
              </div>
              <p class="notice-body">{{ noticeBody(notice) }}</p>
              <div class="notice-meta">
                <span>{{ formatOrderTime(notice.createdAt) }}</span>
                <span v-if="notice.ticketId" class="notice-ticket">{{ notice.ticketId }}</span>
                <span
                  v-if="notice.ticketStatus"
                  class="feedback-ticket-status"
                  :class="notice.ticketStatus"
                >
                  {{ t(`profile.feedbackStatus.${notice.ticketStatus}`) }}
                </span>
                <span v-if="notice.category === 'feedback'" class="notice-action-hint">
                  {{ t('profile.feedbackOpenThread') }}
                </span>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="widget notice-empty">
          <p class="profile-empty-hint">
            {{
              noticeFilter === 'community'
                ? t('profile.noticesCommunityEmpty')
                : t('profile.noticesEmpty')
            }}
          </p>
          <button
            v-if="noticeFilter === 'feedback'"
            type="button"
            class="profile-link-btn"
            @click="openFeedbackFromNotice"
          >
            {{ t('profile.noticesGoFeedback') }}
          </button>
        </div>
      </div>

    </div>

    <!-- 退出登录确认 -->
    <Teleport to="body">
      <div
        v-if="logoutConfirmOpen"
        class="project-modal-mask"
        @click.self="closeLogoutConfirm"
      >
        <div
          class="project-modal logout-confirm-modal"
          role="dialog"
          aria-modal="true"
          :aria-label="t('profile.logout')"
        >
          <header class="project-modal-head">
            <h3>{{ t('profile.logout') }}</h3>
            <button type="button" class="project-modal-close" @click="closeLogoutConfirm">×</button>
          </header>
          <div class="project-modal-body">
            <p class="logout-confirm-text">{{ t('profile.logoutPrompt') }}</p>
          </div>
          <footer class="project-modal-foot">
            <button type="button" class="asset-btn" @click="closeLogoutConfirm">
              {{ t('common.cancel') }}
            </button>
            <button type="button" class="profile-danger-btn" @click="confirmLogout">
              {{ t('profile.logoutConfirm') }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 反馈工单回复弹窗：挂到 body，避免被 panel transform 裁切/带动滚动 -->
    <Teleport to="body">
    <div
      v-if="activeTicket"
      class="project-modal-mask feedback-thread-mask"
      @click.self="closeFeedbackThread"
    >
      <div
        class="project-modal feedback-thread-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="t('profile.feedbackThreadTitle')"
      >
        <header class="project-modal-head">
          <div class="feedback-thread-head">
            <h3>{{ ticketTitle(activeTicket) }}</h3>
            <p class="feedback-thread-sub">
              <span>{{ activeTicket.id }}</span>
              <span>{{ t(`profile.feedbackCategories.${activeTicket.category}`) }}</span>
              <span class="feedback-ticket-status" :class="activeTicket.status">
                {{ t(`profile.feedbackStatus.${activeTicket.status}`) }}
              </span>
            </p>
          </div>
          <button
            type="button"
            class="project-modal-close"
            :aria-label="t('profile.feedbackThreadClose')"
            @click="closeFeedbackThread"
          >
            ×
          </button>
        </header>

        <div ref="threadScrollRef" class="feedback-thread-body">
          <div
            v-for="msg in activeTicket.messages"
            :key="msg.id"
            class="feedback-bubble"
            :class="msg.role"
          >
            <div class="feedback-bubble-meta">
              <span>{{
                msg.role === 'user'
                  ? t('profile.feedbackRoleUser')
                  : t('profile.feedbackRoleSupport')
              }}</span>
              <span>{{ formatOrderTime(msg.createdAt) }}</span>
            </div>
            <p v-if="messageText(msg)" class="feedback-bubble-text">{{ messageText(msg) }}</p>
            <div v-if="msg.images?.length" class="feedback-bubble-images">
              <a
                v-for="img in msg.images"
                :key="img.id"
                class="feedback-bubble-image"
                :href="img.url"
                target="_blank"
                rel="noopener noreferrer"
                @click.stop
              >
                <img :src="img.url" :alt="img.name" />
              </a>
            </div>
          </div>
        </div>

        <footer class="feedback-thread-foot">
          <div v-if="replyImages.length" class="feedback-reply-thumbs">
            <div v-for="file in replyImages" :key="file.id" class="feedback-thumb">
              <img :src="file.url" :alt="file.name" />
              <button
                type="button"
                class="feedback-thumb-remove"
                :aria-label="t('profile.feedbackAttachRemove')"
                @click="removeReplyImage(file.id)"
              >
                ×
              </button>
            </div>
          </div>
          <div class="feedback-reply-composer">
            <textarea
              v-model="replyDraft"
              class="feedback-reply-input"
              rows="4"
              :placeholder="t('profile.feedbackReplyPlaceholder')"
              :disabled="replySending"
              @keydown.ctrl.enter.prevent="sendFeedbackReply"
              @keydown.meta.enter.prevent="sendFeedbackReply"
            />
            <button
              type="button"
              class="feedback-reply-image-btn"
              :disabled="replySending || replyImages.length >= REPLY_IMAGE_MAX"
              :aria-label="t('profile.feedbackReplyAttach')"
              :title="t('profile.feedbackReplyAttach')"
              @click="openReplyFilePicker"
            >
              <NavIcon name="plus" />
            </button>
            <input
              ref="replyFileRef"
              type="file"
              accept="image/*"
              multiple
              class="feedback-file-input"
              @change="onReplyFilesChange"
            />
          </div>
          <div class="feedback-thread-actions">
            <span class="feedback-hint">{{ t('profile.feedbackReplyShortcut') }}</span>
            <button
              type="button"
              class="profile-primary-btn"
              :disabled="!canSendReply"
              @click="sendFeedbackReply"
            >
              {{ replySending ? t('profile.feedbackReplySending') : t('profile.feedbackReplySend') }}
            </button>
          </div>
        </footer>
      </div>
    </div>
    </Teleport>
  </div>
</template>
