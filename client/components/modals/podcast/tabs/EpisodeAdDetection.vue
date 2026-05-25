<template>
  <div style="min-height: 200px">
    <!-- No audio file warning -->
    <template v-if="!hasAudioFile">
      <div class="py-8">
        <widgets-alert type="error">This episode has no audio file and cannot be analyzed.</widgets-alert>
      </div>
    </template>

    <template v-else>
      <!-- Idle state -->
      <div v-if="status === 'idle'" class="py-8 flex flex-col items-center gap-4">
        <p class="text-gray-300 text-sm text-center">Analyze this episode's audio to automatically detect advertisement segments.</p>
        <ui-btn @click="startDetection" :loading="false">Detect Ads</ui-btn>
      </div>

      <!-- Polling / processing state -->
      <div v-else-if="status === 'polling' || status === 'pending'" class="py-8 flex flex-col items-center gap-4">
        <div class="flex items-center gap-3">
          <svg class="animate-spin h-6 w-6 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
          <p class="text-gray-300 text-sm">Analyzing audio for ads… this may take a few minutes.</p>
        </div>
        <ui-btn small type="button" @click="cancelDetection">Cancel</ui-btn>
      </div>

      <!-- Error state -->
      <div v-else-if="status === 'error'" class="py-8 flex flex-col items-center gap-4">
        <widgets-alert type="error">{{ errorMessage }}</widgets-alert>
        <ui-btn @click="resetState">Try Again</ui-btn>
      </div>

      <!-- Completed state -->
      <div v-else-if="status === 'completed'">
        <div v-if="!segments.length" class="py-8 text-center">
          <p class="text-gray-400 text-sm">No ad segments were detected in this episode.</p>
          <ui-btn class="mt-4" small @click="resetState">Re-detect</ui-btn>
        </div>

        <div v-else>
          <div class="flex items-center justify-between mb-3">
            <p class="text-sm text-gray-300">{{ segments.length }} ad segment{{ segments.length !== 1 ? 's' : '' }} detected</p>
            <ui-btn small @click="resetState">Re-detect</ui-btn>
          </div>

          <!-- Segments table -->
          <div class="w-full border border-white/10 rounded overflow-hidden mb-4">
            <div class="grid grid-cols-12 bg-primary text-xs text-gray-400 px-3 py-2 font-semibold uppercase tracking-wide">
              <div class="col-span-3">Start</div>
              <div class="col-span-3">End</div>
              <div class="col-span-2">Confidence</div>
              <div class="col-span-4">Transcript</div>
            </div>
            <div
              v-for="(seg, index) in segments"
              :key="seg.id"
              class="grid grid-cols-12 px-3 py-2 text-sm border-t border-white/5 hover:bg-gray-300/5"
            >
              <div class="col-span-3 text-gray-200 font-mono">{{ formatTimestamp(seg.start_time) }}</div>
              <div class="col-span-3 text-gray-200 font-mono">{{ formatTimestamp(seg.end_time) }}</div>
              <div class="col-span-2">
                <span
                  class="inline-block px-1.5 py-0.5 rounded text-xs font-semibold"
                  :class="confidenceClass(seg)"
                >{{ confidencePercent(seg) }}%</span>
              </div>
              <div class="col-span-4 text-gray-400 text-xs truncate" :title="seg.text">{{ seg.text }}</div>
            </div>
          </div>

          <!-- Save as chapters -->
          <div class="flex justify-end">
            <ui-btn :loading="isSaving" @click="saveAsChapters">Save as Chapters</ui-btn>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
export default {
  props: {
    processing: Boolean,
    libraryItem: {
      type: Object,
      default: () => {}
    },
    episode: {
      type: Object,
      default: () => {}
    }
  },
  data() {
    return {
      status: 'idle', // idle | pending | polling | completed | error
      postId: null,
      taskId: null,
      segments: [],
      errorMessage: '',
      isSaving: false,
      pollIntervalHandle: null
    }
  },
  computed: {
    isProcessing: {
      get() {
        return this.processing
      },
      set(val) {
        this.$emit('update:processing', val)
      }
    },
    episodeId() {
      return this.episode ? this.episode.id : null
    },
    hasAudioFile() {
      return !!this.episode?.audioFile?.metadata?.path
    }
  },
  watch: {
    episode: {
      immediate: true,
      handler(newVal) {
        if (newVal) this.resetState()
      }
    }
  },
  methods: {
    async startDetection() {
      this.isProcessing = true
      this.status = 'pending'
      this.errorMessage = ''
      try {
        const resp = await this.$axios.$post(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}/detect-ads`)
        this.postId = resp.post_id
        this.taskId = resp.task_id
        if (resp.already_processed) {
          await this.fetchResults()
        } else {
          this.startPolling()
        }
      } catch (err) {
        console.error('[EpisodeAdDetection] startDetection failed', err)
        this.errorMessage = err.response?.data || 'Failed to start ad detection'
        this.status = 'error'
        this.isProcessing = false
      }
    },

    startPolling() {
      this.status = 'polling'
      this.pollIntervalHandle = setInterval(async () => {
        await this.checkStatus()
      }, 5000)
    },

    async checkStatus() {
      try {
        const resp = await this.$axios.$get(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}/detect-ads/status`, {
          params: { task_id: this.taskId }
        })
        if (resp.status === 'completed') {
          clearInterval(this.pollIntervalHandle)
          this.pollIntervalHandle = null
          await this.fetchResults()
        } else if (resp.status === 'failed') {
          clearInterval(this.pollIntervalHandle)
          this.pollIntervalHandle = null
          this.errorMessage = 'Ad detection processing failed'
          this.status = 'error'
          this.isProcessing = false
        }
      } catch (err) {
        console.error('[EpisodeAdDetection] checkStatus failed', err)
        clearInterval(this.pollIntervalHandle)
        this.pollIntervalHandle = null
        this.errorMessage = err.response?.data || 'Failed to check processing status'
        this.status = 'error'
        this.isProcessing = false
      }
    },

    async fetchResults() {
      try {
        const resp = await this.$axios.$get(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}/detect-ads/results`, {
          params: { post_id: this.postId }
        })
        this.segments = resp.identifications || []
        this.status = 'completed'
        this.isProcessing = false
      } catch (err) {
        console.error('[EpisodeAdDetection] fetchResults failed', err)
        this.errorMessage = err.response?.data || 'Failed to fetch ad detection results'
        this.status = 'error'
        this.isProcessing = false
      }
    },

    async saveAsChapters() {
      const chapters = this.segments.map((seg, index) => ({
        id: index,
        title: `Ad ${index + 1}`,
        start: seg.start_time,
        end: seg.end_time
      }))
      this.isSaving = true
      try {
        await this.$axios.$patch(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}`, { chapters })
        this.$toast.success('Ad segments saved as chapters')
      } catch (err) {
        console.error('[EpisodeAdDetection] saveAsChapters failed', err)
        this.$toast.error(err.response?.data || 'Failed to save chapters')
      }
      this.isSaving = false
    },

    cancelDetection() {
      clearInterval(this.pollIntervalHandle)
      this.pollIntervalHandle = null
      this.resetState()
    },

    resetState() {
      clearInterval(this.pollIntervalHandle)
      this.pollIntervalHandle = null
      this.status = 'idle'
      this.postId = null
      this.taskId = null
      this.segments = []
      this.errorMessage = ''
      this.isSaving = false
      this.isProcessing = false
    },

    formatTimestamp(seconds) {
      if (seconds == null) return '--:--'
      const h = Math.floor(seconds / 3600)
      const m = Math.floor((seconds % 3600) / 60)
      const s = Math.floor(seconds % 60)
      if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      return `${m}:${String(s).padStart(2, '0')}`
    },

    confidencePercent(seg) {
      const ident = seg.identifications?.[0]
      if (!ident) return 0
      return Math.round((ident.confidence || 0) * 100)
    },

    confidenceClass(seg) {
      const pct = this.confidencePercent(seg)
      if (pct >= 80) return 'bg-red-700 text-red-100'
      if (pct >= 50) return 'bg-yellow-700 text-yellow-100'
      return 'bg-gray-600 text-gray-200'
    }
  },
  beforeDestroy() {
    clearInterval(this.pollIntervalHandle)
  }
}
</script>
