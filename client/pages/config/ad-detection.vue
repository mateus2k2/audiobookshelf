<template>
  <div>
    <app-settings-content :header-text="$strings.LabelAdDetection">
      <form @submit.prevent="submitForm">
        <div class="flex items-center py-2">
          <ui-toggle-switch v-model="adDetectionEnabled" :disabled="savingSettings" />
          <p class="pl-4">{{ $strings.LabelAdDetectionEnabled }}</p>
        </div>

        <div class="flex items-center py-2">
          <ui-toggle-switch v-model="adDetectionAutoTrigger" :disabled="savingSettings || !adDetectionEnabled" />
          <p class="pl-4">{{ $strings.LabelAdDetectionAutoTrigger }}</p>
        </div>

        <ui-text-input-with-label ref="baseUrlInput" v-model="adDetectionBaseUrl" :disabled="savingSettings || !adDetectionEnabled" :label="$strings.LabelAdDetectionBaseUrl" class="mb-2 mt-4" />

        <ui-text-input-with-label ref="apiKeyInput" v-model="adDetectionApiKey" :disabled="savingSettings || !adDetectionEnabled" :label="$strings.LabelAdDetectionApiKey" class="mb-2" />

        <div class="flex items-center justify-end pt-4">
          <ui-btn :loading="savingSettings" type="submit">{{ $strings.ButtonSave }}</ui-btn>
        </div>
      </form>
    </app-settings-content>
  </div>
</template>

<script>
export default {
  asyncData({ store, redirect }) {
    if (!store.getters['user/getIsAdminOrUp']) {
      redirect('/')
    }
  },
  data() {
    return {
      savingSettings: false,
      adDetectionEnabled: false,
      adDetectionAutoTrigger: false,
      adDetectionBaseUrl: null,
      adDetectionApiKey: null
    }
  },
  computed: {
    serverSettings() {
      return this.$store.state.serverSettings || {}
    }
  },
  methods: {
    init() {
      this.adDetectionEnabled = !!this.serverSettings.adDetectionEnabled
      this.adDetectionAutoTrigger = !!this.serverSettings.adDetectionAutoTrigger
      this.adDetectionBaseUrl = this.serverSettings.adDetectionBaseUrl || null
      this.adDetectionApiKey = null
    },
    submitForm() {
      const updatePayload = {
        adDetectionEnabled: this.adDetectionEnabled,
        adDetectionAutoTrigger: this.adDetectionEnabled && this.adDetectionAutoTrigger,
        adDetectionBaseUrl: this.adDetectionBaseUrl || null
      }
      // Only overwrite the API key if the admin typed a new one - the server never sends
      // the existing key back to the browser, so an empty field does not mean "no key".
      if (this.adDetectionApiKey) {
        updatePayload.adDetectionApiKey = this.adDetectionApiKey
      }

      this.savingSettings = true
      this.$store
        .dispatch('updateServerSettings', updatePayload)
        .then((response) => {
          this.savingSettings = false
          if (response.error) {
            this.$toast.error(response.error)
          } else {
            this.$toast.success(this.$strings.ToastSettingsUpdateSuccess)
            this.init()
          }
        })
        .catch((error) => {
          console.error('Failed to update ad detection settings', error)
          this.savingSettings = false
          this.$toast.error(this.$strings.ToastFailedToUpdate)
        })
    }
  },
  mounted() {
    this.init()
  }
}
</script>
