import { reactive } from 'vue'
import type { EpisodeScript } from '@/types'

/**
 * 按集缓存剧本（前端态）
 * 后续可换成 Pinia / 服务端持久化，组件仍通过本 API 访问
 */
const scriptsByEpisode = reactive<Record<string, EpisodeScript | undefined>>({})

export function useEpisodeScripts() {
  function getScript(episodeId: string) {
    return scriptsByEpisode[episodeId] ?? null
  }

  function setScript(script: EpisodeScript) {
    scriptsByEpisode[script.episodeId] = script
  }

  function clearScript(episodeId: string) {
    delete scriptsByEpisode[episodeId]
  }

  return {
    getScript,
    setScript,
    clearScript,
  }
}
