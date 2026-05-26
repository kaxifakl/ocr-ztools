<script setup lang="ts">
import { ref, reactive, watch, onMounted, onUnmounted } from 'vue'
import { PaddleOCR } from '@paddleocr/paddleocr-js'

const props = defineProps({
  enterAction: {
    type: Object,
    required: true
  }
})

const imagePreview = ref('')
const ocrResult = reactive<OcrResult>({ text: '', error: '', status: 'idle' })
const isRecognizing = ref(false)

type PaddleOcrInstance = Awaited<ReturnType<typeof PaddleOCR.create>>

let paddleOcrInstance: PaddleOcrInstance | null = null
let paddleOcrInitializing: Promise<PaddleOcrInstance> | null = null

const imageExtensions = ['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif', '.tiff', '.tif']

const isImageFile = (filePath: string) => {
  const ext = filePath.toLowerCase().substring(filePath.lastIndexOf('.'))
  return imageExtensions.includes(ext)
}

const customFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input)
  const arrayBuffer = await window.services.fetchUrl(url)
  return new Response(arrayBuffer, {
    status: 200,
    headers: { 'Content-Type': 'application/octet-stream' }
  })
}

const getPaddleOcrInstance = async (): Promise<PaddleOcrInstance> => {
  if (paddleOcrInstance) return paddleOcrInstance
  if (paddleOcrInitializing) return paddleOcrInitializing

  paddleOcrInitializing = PaddleOCR.create({
    lang: 'ch',
    ocrVersion: 'PP-OCRv5',
    worker: false,
    fetch: customFetch,
    initialize: false,
    ortOptions: {
      backend: 'auto'
    }
  }).then(async instance => {
    ;(instance as any).ensureServedFromHttp = () => {}
    await instance.initialize()
    paddleOcrInstance = instance
    return instance
  }).finally(() => {
    paddleOcrInitializing = null
  })

  return paddleOcrInitializing
}

const recognize = async () => {
  if (!imagePreview.value) return

  isRecognizing.value = true
  ocrResult.text = ''
  ocrResult.error = ''
  ocrResult.status = 'recognizing'

  try {
    const res = await fetch(imagePreview.value)
    const blob = await res.blob()
    const ocr = await getPaddleOcrInstance()
    const [result] = await ocr.predict(blob)
    if (result && result.items && result.items.length > 0) {
      ocrResult.text = result.items.map((item: any) => item.text).join('\n')
      ocrResult.status = 'success'
    } else {
      ocrResult.error = '未识别到文字内容'
      ocrResult.status = 'fail'
    }
  } catch (err: any) {
    ocrResult.error = err.message || 'OCR 识别失败'
    ocrResult.status = 'fail'
  }

  isRecognizing.value = false
}

const loadImageFromPath = (filePath: string) => {
  if (!isImageFile(filePath)) {
    ocrResult.error = '不支持的文件格式，请选择图片文件'
    ocrResult.status = 'fail'
    return
  }
  imagePreview.value = window.services.readFileAsBase64(filePath)
  resetResults()
}

const loadImageFromBase64 = (base64: string) => {
  imagePreview.value = base64
  resetResults()
}

const resetResults = () => {
  ocrResult.text = ''
  ocrResult.error = ''
  ocrResult.status = 'idle'
}

const handleOpenDialog = () => {
  const files = window.ztools.showOpenDialog({
    title: '选择图片',
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'webp', 'gif', 'tiff'] }],
    properties: ['openFile']
  })
  if (!files) return
  loadImageFromPath(files[0])
}

const handleCopy = (text: string) => {
  if (text) {
    window.ztools.copyText(text)
    window.ztools.showNotification('已复制到剪贴板')
  }
}

const handleSave = (text: string) => {
  if (!text) return
  try {
    const outputPath = window.services.writeTextFile(text)
    window.ztools.shellShowItemInFolder(outputPath)
  } catch {
    window.ztools.showNotification('文件保存出错了！')
  }
}

const handlePaste = async (e: ClipboardEvent) => {
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      e.preventDefault()
      const blob = item.getAsFile()
      if (!blob) continue
      const reader = new FileReader()
      reader.onload = async () => {
        imagePreview.value = reader.result as string
        resetResults()
        await recognize()
      }
      reader.readAsDataURL(blob)
      return
    }
  }
}

const statusLabel = (status: OcrResult['status']) => {
  switch (status) {
    case 'recognizing': return '识别中...'
    case 'success': return '识别成功'
    case 'fail': return '识别失败'
    default: return ''
  }
}

const statusClass = (status: OcrResult['status']) => {
  switch (status) {
    case 'recognizing': return 'ocr-status-loading'
    case 'success': return 'ocr-status-success'
    case 'fail': return 'ocr-status-fail'
    default: return ''
  }
}

const handleDragOver = (e: DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
}

const handleDrop = async (e: DragEvent) => {
  e.preventDefault()
  e.stopPropagation()
  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = async () => {
    imagePreview.value = reader.result as string
    resetResults()
    await recognize()
  }
  reader.readAsDataURL(file)
}

onMounted(() => {
  document.addEventListener('paste', handlePaste)
  document.addEventListener('dragover', handleDragOver)
  document.addEventListener('drop', handleDrop)
})

onUnmounted(() => {
  document.removeEventListener('paste', handlePaste)
  document.removeEventListener('dragover', handleDragOver)
  document.removeEventListener('drop', handleDrop)
  if (paddleOcrInstance) {
    paddleOcrInstance.dispose()
    paddleOcrInstance = null
  }
})

watch(
  () => props.enterAction,
  async (enterAction: any) => {
    if (enterAction.type === 'files') {
      loadImageFromPath(enterAction.payload[0].path)
    } else if (enterAction.type === 'img') {
      loadImageFromBase64(enterAction.payload)
    }
    if (imagePreview.value) {
      await recognize()
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="ocr">
    <div class="ocr-toolbar">
      <button @click="handleOpenDialog" :disabled="isRecognizing">选择图片</button>
      <button @click="recognize" :disabled="!imagePreview || isRecognizing">识别</button>
    </div>

    <div class="ocr-content">
      <div class="ocr-panel ocr-panel-left">
        <div class="ocr-panel-title">图片</div>
        <div class="ocr-panel-body">
          <img v-if="imagePreview" :src="imagePreview" alt="预览" />
          <div v-else class="ocr-placeholder">请选择或粘贴图片</div>
        </div>
      </div>
      <div class="ocr-panel ocr-panel-right">
        <div class="ocr-panel-title">
          <span>识别结果</span>
          <span v-if="ocrResult.status !== 'idle'" :class="statusClass(ocrResult.status)">{{ statusLabel(ocrResult.status) }}</span>
        </div>
        <div class="ocr-panel-body">
          <div v-if="ocrResult.status === 'recognizing'" class="ocr-loading">识别中...</div>
          <pre v-else-if="ocrResult.text">{{ ocrResult.text }}</pre>
          <div v-else-if="ocrResult.error" class="ocr-error">{{ ocrResult.error }}</div>
          <div v-else class="ocr-placeholder">等待识别</div>
        </div>
        <div v-if="ocrResult.text" class="ocr-result-actions">
          <button @click="handleCopy(ocrResult.text)">复制</button>
          <button @click="handleSave(ocrResult.text)">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.ocr {
  padding: 20px;
  box-sizing: border-box;
  height: 100vh;
  display: flex;
  flex-direction: column;
  user-select: none;
}

.ocr-toolbar {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
  flex-shrink: 0;
}

.ocr-toolbar button {
  padding: 0 16px;
  border-radius: 6px;
  font-size: 13px;
}

.ocr-content {
  display: flex;
  gap: 16px;
  flex: 1;
  min-height: 0;
}

.ocr-panel {
  border: 1px solid #ddd;
  border-radius: 7px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ocr-panel-left {
  flex: 1;
}

.ocr-panel-right {
  flex: 1;
}

.ocr-panel-title {
  font-size: 12px;
  color: #888;
  padding: 8px 12px;
  border-bottom: 1px solid #ddd;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ocr-status-loading {
  font-size: 12px;
  color: #888;
}

.ocr-status-success {
  font-size: 12px;
  color: #4caf50;
}

.ocr-status-fail {
  font-size: 12px;
  color: #f44336;
}

.ocr-panel-body {
  flex: 1;
  padding: 12px;
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ocr-panel-body img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.ocr-panel-body pre {
  width: 100%;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  text-align: left;
  align-self: flex-start;
  user-select: text;
}

.ocr-placeholder {
  color: #bbb;
  font-size: 14px;
}

.ocr-loading {
  color: #888;
  font-size: 14px;
}

.ocr-error {
  color: red;
  font-size: 14px;
}

.ocr-result-actions {
  display: flex;
  gap: 8px;
  padding: 6px 12px;
  border-top: 1px solid #eee;
  flex-shrink: 0;
}

.ocr-result-actions button {
  padding: 2px 12px;
  border-radius: 4px;
  font-size: 12px;
}

@media (prefers-color-scheme: dark) {
  .ocr-panel {
    border-color: #555;
  }

  .ocr-panel-title {
    border-bottom-color: #555;
  }

  .ocr-result-actions {
    border-top-color: #444;
  }
}
</style>