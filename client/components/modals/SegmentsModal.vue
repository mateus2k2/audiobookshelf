<template>
  <modals-modal v-model="show" name="segments" :width="600" :height="'unset'">
    <div id="segments-modal-wrapper" ref="container" class="w-full rounded-lg bg-bg box-shadow-md overflow-y-auto overflow-x-hidden" style="max-height: 80vh">
      <template v-for="segment in segments">
        <div :key="segment.id" :id="`segment-row-${segment.id}`" class="flex items-center px-6 py-3 justify-start cursor-pointer relative" :class="getSegmentClass(segment)" @click="clickSegment(segment)">
          <div class="flex items-center">
            <div class="w-3 h-3 rounded-full mr-3" :class="getSegmentTypeColor(segment.type)"></div>
            <p class="segment-title truncate text-sm md:text-base">
              {{ segment.title }}
            </p>
          </div>
          <span class="font-mono text-xxs sm:text-xs text-gray-400 pl-2 whitespace-nowrap">{{ $elapsedPrettyExtended((segment.end - segment.start) / _playbackRate) }}</span>
          <span class="grow" />
          <span class="font-mono text-xs sm:text-sm text-gray-300">{{ $secondsToTimestamp(segment.start / _playbackRate) }}</span>

          <div v-show="segment.id === currentSegmentId" class="w-0.5 h-full absolute top-0 left-0 bg-yellow-400" />
        </div>
      </template>
    </div>
  </modals-modal>
</template>

<script>
export default {
  props: {
    value: Boolean,
    segments: {
      type: Array,
      default: () => []
    },
    currentSegment: {
      type: Object,
      default: () => null
    },
    playbackRate: Number
  },
  data() {
    return {}
  },
  computed: {
    show: {
      get() {
        return this.value
      },
      set(val) {
        this.$emit('input', val)
      }
    },
    _playbackRate() {
      if (!this.playbackRate || isNaN(this.playbackRate)) return 1
      return this.playbackRate
    },
    currentSegmentId() {
      return this.currentSegment?.id || null
    },
    currentSegmentStart() {
      return (this.currentSegment?.start || 0) / this._playbackRate
    }
  },
  methods: {
    clickSegment(segment) {
      this.$emit('select', segment)
    },
    getSegmentClass(segment) {
      if (segment.id === this.currentSegmentId) {
        return 'bg-yellow-400/20 hover:bg-yellow-400/10'
      } else if (segment.end / this._playbackRate <= this.currentSegmentStart) {
        return 'bg-success/10 hover:bg-success/5'
      } else {
        return 'hover:bg-primary/10'
      }
    },
    getSegmentTypeColor(type) {
      const colors = {
        intro: 'bg-blue-500',
        content: 'bg-green-500',
        ad: 'bg-red-500',
        outro: 'bg-purple-500',
        music: 'bg-yellow-500',
        interview: 'bg-indigo-500'
      }
      return colors[type] || 'bg-gray-500'
    },
    scrollToSegment() {
      if (!this.currentSegmentId) return

      if (this.$refs.container) {
        const currSegmentEl = document.getElementById(`segment-row-${this.currentSegmentId}`)
        if (currSegmentEl) {
          const containerHeight = this.$refs.container.clientHeight
          this.$refs.container.scrollTo({ top: currSegmentEl.offsetTop - containerHeight / 2 })
        }
      }
    }
  },
  updated() {
    if (this.value) {
      this.$nextTick(this.scrollToSegment)
    }
  }
}
</script>

<style>
#segments-modal-wrapper .segment-title {
  max-width: calc(100% - 120px);
}
@media (min-width: 640px) {
  #segments-modal-wrapper .segment-title {
    max-width: calc(100% - 150px);
  }
}
</style>