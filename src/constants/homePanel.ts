import type { InjectionKey } from 'vue'
import type { PanelId, UserProfile } from '@/types'

export const HOME_PANEL_SWITCH_KEY: InjectionKey<(id: PanelId) => void> = Symbol('homePanelSwitch')

/** 个人资料更新后同步顶栏头像等 */
export const PROFILE_SYNC_KEY: InjectionKey<(profile: UserProfile) => void> = Symbol('profileSync')
