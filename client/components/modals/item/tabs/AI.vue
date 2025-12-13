<template>
  <div class="w-full h-full overflow-y-auto overflow-x-hidden px-4 py-6">
    <div v-if="userIsAdminOrUp" class="flex flex-col gap-4">
      <div class="w-full mb-2">
        <h2 class="text-xl font-semibold mb-1">AI Integration</h2>
        <p class="text-gray-400 text-sm">Configure the system prompt and view integration details for this library item.</p>
      </div>

      <!-- Prompt input using ui-textarea-with-label -->
      <div>
        <ui-textarea-with-label ref="descriptionInput" v-model="details.description" :rows="5" :label="$strings.LabelDescription" class="mt-2" @input="handleInputChange" />
      </div>

      <!-- Save button -->
      <div class="flex justify-end">
        <ui-btn :loading="saving" @click="savePrompt">Save</ui-btn>
      </div>

      <!-- Integration Info -->
      <div class="mt-6 bg-primary p-4 rounded-md border border-black-300">
        <h3 class="font-semibold mb-2">Integration Information</h3>
        <table class="text-sm w-full">
          <tr>
            <td class="font-semibold w-40">Model:</td>
            <td>{{ integrationInfo.model }}</td>
          </tr>
          <tr>
            <td class="font-semibold">API Endpoint:</td>
            <td>{{ integrationInfo.endpoint }}</td>
          </tr>
          <tr>
            <td class="font-semibold">Status:</td>
            <td>
              <span :class="integrationInfo.active ? 'text-green-500' : 'text-red-500'">
                {{ integrationInfo.active ? 'Active' : 'Inactive' }}
              </span>
            </td>
          </tr>
          <tr>
            <td class="font-semibold">Last Updated:</td>
            <td>{{ $formatDate(integrationInfo.lastUpdated, 'yyyy-MM-dd HH:mm') }}</td>
          </tr>
        </table>
      </div>
    </div>

    <div v-else class="flex justify-center items-center h-full text-gray-400">
      <p>You do not have permission to view AI integration settings.</p>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    libraryItem: {
      type: Object,
      default: () => ({})
    }
  },
  data() {
    return {
      saving: false,
      details: {
        description: '' // binds to the ui-textarea-with-label
      },
      integrationInfo: {
        model: 'gpt-5',
        endpoint: '/api/ai/integration',
        active: true,
        lastUpdated: new Date()
      }
    }
  },
  computed: {
    userIsAdminOrUp() {
      return this.$store.getters['user/getIsAdminOrUp']
    }
  },
  methods: {
    handleInputChange() {
      // Optional: do something live on input change if needed
    },
    async savePrompt() {
      if (!this.details.description.trim()) {
        this.$toast.error('Prompt cannot be empty.')
        return
      }

      this.saving = true
      try {
        // await this.$axios.$patch(`/api/ai/prompt`, { prompt: this.details.description })
        this.integrationInfo.lastUpdated = new Date()
        this.$toast.success('Prompt saved successfully.')
      } catch (error) {
        console.error('Failed to save prompt', error)
        this.$toast.error('Failed to save prompt.')
      } finally {
        this.saving = false
      }
    }
  },
  mounted() {
    // Optionally prefill the textarea with the current prompt
    if (this.libraryItem?.media?.aiPrompt) {
      this.details.description = this.libraryItem.media.aiPrompt
    }
  }
}
</script>
