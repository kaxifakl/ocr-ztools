<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Ocr from './Ocr/index.vue'

const enterAction = ref<any>({})

onMounted(() => {
  if (!window.ztools) return
  window.ztools.onPluginEnter((action) => {
    enterAction.value = action
  })
})
</script>

<template>
  <Ocr :enter-action="enterAction" />
</template>
