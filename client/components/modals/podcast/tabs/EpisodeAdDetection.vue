<template>
  <div>
    <div v-if="!adDetectionEnabled" class="py-4">
      <p class="text-sm text-gray-300">{{ $strings.LabelAdDetection }} {{ $strings.MessageAdDetectionNotEnabled }}</p>
    </div>
    <div v-else>
      <div class="flex items-center pt-2 pb-4">
        <p class="pr-2 text-sm text-gray-300">{{ $strings.LabelAdSegmentStatus }}:</p>
        <span class="rounded-full px-3 py-1 text-xs font-semibold" :class="statusBadgeClass">{{ statusText }}</span>
        <div class="grow" />
        <ui-btn small :loading="loading" color="bg-primary" class="mr-2" @click="fetchStatus">{{ $strings.ButtonRefresh }}</ui-btn>
        <ui-btn small :loading="identifying" @click="identify">{{ $strings.ButtonIdentifyAds }}</ui-btn>
      </div>

      <table v-if="segments.length" class="text-sm tracksTable w-full">
        <tr>
          <th class="text-left">{{ $strings.LabelAdSegmentStart }}</th>
          <th class="text-left">{{ $strings.LabelAdSegmentEnd }}</th>
          <th class="text-left">{{ $strings.LabelAdSegmentConfidence }}</th>
        </tr>
        <tr v-for="(segment, index) in segments" :key="index">
          <td class="font-mono">{{ $secondsToTimestamp(segment.start) }}</td>
          <td class="font-mono">{{ $secondsToTimestamp(segment.end) }}</td>
          <td class="font-mono">{{ segment.confidence != null ? Math.round(segment.confidence * 100) + '%' : '-' }}</td>
        </tr>
      </table>
      <p v-else-if="status === 'completed'" class="text-sm text-gray-300 py-4">{{ $strings.MessageNoAdSegmentsFound }}</p>
    </div>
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
      loading: false,
      identifying: false,
      status: null,
      segments: []
    }
  },
  watch: {
    episode: {
      immediate: true,
      handler(newVal) {
        if (newVal) this.fetchStatus()
      }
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
    adDetectionEnabled() {
      return !!this.$store.state.serverSettings?.adDetectionEnabled
    },
    statusText() {
      if (!this.status) return this.$strings.LabelNotStarted
      if (this.status === 'pending') return this.$strings.LabelAdSegmentStatusPending
      if (this.status === 'completed') return this.$strings.LabelAdSegmentStatusCompleted
      if (this.status === 'failed') return this.$strings.LabelAdSegmentStatusFailed
      return this.status
    },
    statusBadgeClass() {
      if (this.status === 'completed') return 'bg-success/20 text-success'
      if (this.status === 'failed') return 'bg-error/20 text-error'
      if (this.status === 'pending') return 'bg-warning/20 text-warning'
      return 'bg-black-400 text-gray-300'
    }
  },
  methods: {
    async fetchStatus() {
      if (!this.adDetectionEnabled || !this.episodeId) return
      this.loading = true
      const result = await this.$axios.$get(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}/ad-segments`).catch((error) => {
        console.error('Failed to fetch ad segment status', error)
        this.$toast.error(error?.response?.data || this.$strings.ToastFailedToUpdate)
        return null
      })
      this.loading = false
      if (result) {
        this.status = result.status || null
        this.segments = result.segments || []
      }
    },
    async identify() {
      if (!this.adDetectionEnabled || !this.episodeId || this.identifying) return
      this.identifying = true
      const result = await this.$axios.$post(`/api/podcasts/${this.libraryItem.id}/episode/${this.episodeId}/ad-segments/identify`).catch((error) => {
        console.error('Failed to trigger ad segment identification', error)
        this.$toast.error(error?.response?.data || this.$strings.ToastFailedToUpdate)
        return null
      })
      this.identifying = false
      if (result) {
        this.status = result.status || null
        this.segments = result.segments || []
      }
    },
    adIdentificationStatusUpdated(data) {
      if (data.episodeId !== this.episodeId) return
      this.status = data.status || this.status
      if (data.segments) this.segments = data.segments
    }
  },
  mounted() {
    this.$eventBus.$on('ad_identification_status', this.adIdentificationStatusUpdated)
  },
  beforeDestroy() {
    this.$eventBus.$off('ad_identification_status', this.adIdentificationStatusUpdated)
  }
}
</script>
