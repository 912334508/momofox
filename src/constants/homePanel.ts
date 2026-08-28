import type { InjectionKey } from 'vue'
import type { PanelId } from '@/types'

export const HOME_PANEL_SWITCH_KEY: InjectionKey<(id: PanelId) => void> = Symbol('homePanelSwitch')
