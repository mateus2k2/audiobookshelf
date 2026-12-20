const axios = require('axios').default
const Logger = require('../Logger')
const SocketAuthority = require('../SocketAuthority')

class AdSegmentManager {
  #submitTimeout = 15000
  #pollTimeout = 10000
  #pollIntervalMs = 10000
  #pollMaxDurationMs = 30 * 60 * 1000

  constructor() {
    /** @type {Map<string, { taskId: number, timer: NodeJS.Timeout, startedAt: number }>} */
    this.pendingPolls = new Map()
  }

  isEnabled() {
    return !!(global.ServerSettings.adDetectionEnabled && global.ServerSettings.adDetectionBaseUrl)
  }

  #axiosOptions(timeout) {
    const options = { timeout }
    if (global.ServerSettings.adDetectionApiKey) {
      options.headers = { Authorization: `Bearer ${global.ServerSettings.adDetectionApiKey}` }
    }
    return options
  }

  #baseUrl() {
    return global.ServerSettings.adDetectionBaseUrl.replace(/\/+$/, '')
  }

  /**
   * Submits an episode for ad-segment identification. Safe to call repeatedly for the
   * same episode - the identification backend dedupes by guid.
   *
   * @param {import('../models/LibraryItem')} libraryItem
   * @param {import('../models/PodcastEpisode')} episode
   * @returns {Promise<{postId: number, taskId: number, alreadyProcessed: boolean, taskStatus: string|undefined}>}
   */
  async submitEpisode(libraryItem, episode) {
    if (!this.isEnabled()) {
      throw new Error('Ad detection is not enabled')
    }
    if (!episode.audioFile?.metadata?.path) {
      throw new Error('Episode has no audio file path')
    }

    const payload = {
      title: episode.title,
      guid: episode.id,
      file_path: episode.audioFile.metadata.path
    }
    if (libraryItem.media?.language) payload.language = libraryItem.media.language
    if (episode.description) payload.description = episode.description

    const url = `${this.#baseUrl()}/process`
    const res = await axios.post(url, payload, this.#axiosOptions(this.#submitTimeout))
    const data = res.data || {}

    Logger.debug(`[AdSegmentManager] submitEpisode: episode "${episode.title}" post_id=${data.post_id} task_id=${data.task_id} already_processed=${data.already_processed}`)

    this.#emitStatus(libraryItem, episode, data.task_status || 'pending')
    this.#schedulePoll(libraryItem, episode, data.task_id, data.post_id)

    return { postId: data.post_id, taskId: data.task_id, alreadyProcessed: !!data.already_processed, taskStatus: data.task_status }
  }

  /**
   * Fetches the current identification status/segments for an episode by re-querying
   * the identification backend directly. Nothing is persisted locally - the backend
   * is always the source of truth.
   *
   * @param {import('../models/LibraryItem')} libraryItem
   * @param {import('../models/PodcastEpisode')} episode
   * @returns {Promise<{enabled: boolean, status?: string, taskId?: number, postId?: number, segments?: Array}>}
   */
  async getStatus(libraryItem, episode) {
    if (!this.isEnabled()) {
      return { enabled: false }
    }

    const { postId, taskId } = await this.submitEpisode(libraryItem, episode)
    const status = await this.#fetchTaskStatus(taskId)

    const result = { enabled: true, status, taskId, postId }
    if (status === 'completed') {
      result.segments = await this.#fetchIdentifications(postId)
    }
    return result
  }

  /**
   * Explicit manual trigger (e.g. "Identify Ads" button). Functionally identical to
   * getStatus - the backend already handles retrying failed tasks and deduping
   * pending/completed ones on POST /process.
   *
   * @param {import('../models/LibraryItem')} libraryItem
   * @param {import('../models/PodcastEpisode')} episode
   */
  async triggerManual(libraryItem, episode) {
    return this.getStatus(libraryItem, episode)
  }

  async #fetchTaskStatus(taskId) {
    const url = `${this.#baseUrl()}/task/${taskId}`
    const res = await axios.get(url, this.#axiosOptions(this.#pollTimeout))
    return res.data?.status
  }

  async #fetchIdentifications(postId) {
    const url = `${this.#baseUrl()}/identifications/${postId}`
    const res = await axios.get(url, this.#axiosOptions(this.#pollTimeout))
    const identifications = res.data?.identifications || []
    return identifications.map((segment) => {
      const best = (segment.identifications || []).reduce((highest, id) => (!highest || id.confidence > highest.confidence ? id : highest), null)
      return {
        start: segment.start_time,
        end: segment.end_time,
        text: segment.text,
        label: best?.label,
        confidence: best?.confidence
      }
    })
  }

  #emitStatus(libraryItem, episode, status, segments) {
    SocketAuthority.emitter('ad_identification_status', {
      libraryItemId: libraryItem.id,
      episodeId: episode.id,
      status,
      segments
    })
  }

  /**
   * Best-effort in-memory polling so completion is pushed over the socket instead of
   * requiring the client to keep refreshing. This is a cache for timers only - it is
   * never used as a source of truth and does not survive a server restart.
   *
   * @param {import('../models/LibraryItem')} libraryItem
   * @param {import('../models/PodcastEpisode')} episode
   * @param {number} taskId
   * @param {number} postId
   */
  #schedulePoll(libraryItem, episode, taskId, postId) {
    if (!taskId || this.pendingPolls.has(episode.id)) return

    const startedAt = Date.now()
    const poll = async () => {
      try {
        const status = await this.#fetchTaskStatus(taskId)
        if (status === 'completed' || status === 'failed') {
          this.pendingPolls.delete(episode.id)
          const segments = status === 'completed' ? await this.#fetchIdentifications(postId) : undefined
          this.#emitStatus(libraryItem, episode, status, segments)
          return
        }
        if (Date.now() - startedAt > this.#pollMaxDurationMs) {
          Logger.warn(`[AdSegmentManager] Giving up polling episode "${episode.title}" (task ${taskId}) after ${this.#pollMaxDurationMs}ms`)
          this.pendingPolls.delete(episode.id)
          return
        }
        const entry = this.pendingPolls.get(episode.id)
        if (entry) entry.timer = setTimeout(poll, this.#pollIntervalMs)
      } catch (error) {
        Logger.error(`[AdSegmentManager] Poll error for episode "${episode.title}" (task ${taskId})`, error.message)
        this.pendingPolls.delete(episode.id)
      }
    }

    this.pendingPolls.set(episode.id, { taskId, timer: setTimeout(poll, this.#pollIntervalMs), startedAt })
  }
}
module.exports = new AdSegmentManager()
