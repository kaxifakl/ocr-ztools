<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

type OcrServiceType = 'general_basic' | 'accurate_basic'

const props = defineProps({
  enterAction: {
    type: Object,
    required: true
  }
})

const imagePreview = ref('')
const ocrResult = reactive<OcrResult>({ text: '', error: '', status: 'idle' })
const apiConfig = reactive({
  apiKey: '',
  secretKey: '',
  serviceType: 'general_basic' as OcrServiceType,
  languageType: 'CHN_ENG',
  detectDirection: true
})
const settingsDraft = reactive({
  apiKey: '',
  secretKey: '',
  serviceType: 'general_basic' as OcrServiceType,
  languageType: 'CHN_ENG',
  detectDirection: true
})
const configError = ref('')
const isRecognizing = ref(false)
const showSecret = ref(false)
const settingsOpen = ref(true)
const copyTipVisible = ref(false)
let copyTipTimer: ReturnType<typeof setTimeout> | undefined

const imageExtensions = ['.png', '.jpg', '.jpeg', '.bmp']
const imageMimeTypes = ['image/png', 'image/jpeg', 'image/bmp']
const serviceOptions = [
  { value: 'general_basic', label: '通用文字识别（标准版）' },
  { value: 'accurate_basic', label: '通用文字识别（高精度版）' }
]
const languageOptions = [
  { value: 'CHN_ENG', label: '中英文混合' },
  { value: 'ENG', label: '英文' },
  { value: 'JAP', label: '日语' },
  { value: 'KOR', label: '韩语' },
  { value: 'FRE', label: '法语' },
  { value: 'SPA', label: '西班牙语' },
  { value: 'POR', label: '葡萄牙语' },
  { value: 'GER', label: '德语' },
  { value: 'ITA', label: '意大利语' },
  { value: 'RUS', label: '俄语' }
]

const hasCredentials = computed(() => Boolean(apiConfig.apiKey.trim() && apiConfig.secretKey.trim()))
const selectedServiceLabel = computed(() => {
  return serviceOptions.find((option) => option.value === apiConfig.serviceType)?.label || serviceOptions[0].label
})
const selectedLanguageLabel = computed(() => {
  return languageOptions.find((option) => option.value === apiConfig.languageType)?.label || languageOptions[0].label
})

const openSettings = (errorMessage = '') => {
  Object.assign(settingsDraft, apiConfig)
  configError.value = errorMessage
  showSecret.value = false
  settingsOpen.value = true
}

const closeSettings = () => {
  settingsOpen.value = false
  configError.value = ''
}

const saveSettings = () => {
  const apiKey = settingsDraft.apiKey.trim()
  const secretKey = settingsDraft.secretKey.trim()
  if (!apiKey || !secretKey) {
    configError.value = '请填写 API Key 和 Secret Key'
    return
  }

  Object.assign(apiConfig, settingsDraft, { apiKey, secretKey })
  closeSettings()
}

const isImageFile = (filePath: string) => {
  const normalizedPath = filePath.toLowerCase()
  return imageExtensions.some((extension) => normalizedPath.endsWith(extension))
}

const isSupportedImageFile = (file: File) => {
  return imageMimeTypes.includes(file.type.toLowerCase()) || isImageFile(file.name)
}

const resetResults = () => {
  ocrResult.text = ''
  ocrResult.error = ''
  ocrResult.status = 'idle'
}

const setResultError = (message: string) => {
  ocrResult.text = ''
  ocrResult.error = message
  ocrResult.status = 'fail'
}

const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return '百度 OCR 识别失败'
}

const recognize = async () => {
  if (!imagePreview.value || isRecognizing.value) return

  if (!hasCredentials.value) {
    openSettings('请先填写 API Key 和 Secret Key')
    return
  }

  configError.value = ''
  isRecognizing.value = true
  ocrResult.text = ''
  ocrResult.error = ''
  ocrResult.status = 'recognizing'

  try {
    const result = await window.services.baiduOcr({
      apiKey: apiConfig.apiKey,
      secretKey: apiConfig.secretKey,
      image: imagePreview.value,
      serviceType: apiConfig.serviceType,
      languageType: apiConfig.languageType,
      detectDirection: apiConfig.detectDirection
    })

    if (result.words.length > 0) {
      ocrResult.text = result.words.join('\n')
      ocrResult.status = 'success'
    } else {
      setResultError('未识别到文字内容')
    }
  } catch (error) {
    setResultError(getErrorMessage(error))
  } finally {
    isRecognizing.value = false
  }
}

const loadImageFromPath = (filePath: string) => {
  if (!isImageFile(filePath)) {
    setResultError('百度 OCR 仅支持 JPG、JPEG、PNG、BMP 图片')
    return false
  }

  try {
    imagePreview.value = window.services.readFileAsBase64(filePath)
    resetResults()
    return true
  } catch (error) {
    setResultError(getErrorMessage(error))
    return false
  }
}

const loadImageFromBase64 = (base64: string) => {
  const mimeMatch = /^data:(image\/[^;,]+)/i.exec(base64)
  if (mimeMatch && !imageMimeTypes.includes(mimeMatch[1].toLowerCase())) {
    setResultError('百度 OCR 仅支持 JPG、JPEG、PNG、BMP 图片')
    return false
  }

  imagePreview.value = base64
  resetResults()
  return true
}

const loadImageFromFile = (file: File, autoRecognize = true) => {
  if (!isSupportedImageFile(file)) {
    setResultError('百度 OCR 仅支持 JPG、JPEG、PNG、BMP 图片')
    return
  }

  const reader = new FileReader()
  reader.onload = async () => {
    if (typeof reader.result !== 'string') return
    imagePreview.value = reader.result
    resetResults()
    if (autoRecognize && hasCredentials.value) await recognize()
  }
  reader.onerror = () => setResultError('图片读取失败')
  reader.readAsDataURL(file)
}

const handleOpenDialog = () => {
  const files = window.ztools.showOpenDialog({
    title: '选择图片',
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'bmp'] }],
    properties: ['openFile']
  })
  if (!files?.length) return
  loadImageFromPath(files[0])
}

const handleCopy = (text: string) => {
  if (!text) return
  window.ztools.copyText(text)
  copyTipVisible.value = true
  if (copyTipTimer) clearTimeout(copyTipTimer)
  copyTipTimer = setTimeout(() => {
    copyTipVisible.value = false
    copyTipTimer = undefined
  }, 2000)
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

const handlePaste = (event: ClipboardEvent) => {
  const items = event.clipboardData?.items
  if (!items) return

  for (const item of items) {
    if (!item.type.startsWith('image/')) continue
    event.preventDefault()
    const file = item.getAsFile()
    if (file) loadImageFromFile(file)
    return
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

const handleDragOver = (event: DragEvent) => {
  event.preventDefault()
  event.stopPropagation()
}

const handleDrop = (event: DragEvent) => {
  event.preventDefault()
  event.stopPropagation()
  const file = event.dataTransfer?.files[0]
  if (file) loadImageFromFile(file)
}

const handleCredentialInput = () => {
  configError.value = ''
}

const openBaiduDocs = () => {
  window.ztools.shellOpenExternal('https://aca.bce.baidu.com/doc/OCR/index.html')
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && settingsOpen.value) closeSettings()
}

onMounted(() => {
  document.addEventListener('paste', handlePaste)
  document.addEventListener('dragover', handleDragOver)
  document.addEventListener('drop', handleDrop)
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('paste', handlePaste)
  document.removeEventListener('dragover', handleDragOver)
  document.removeEventListener('drop', handleDrop)
  document.removeEventListener('keydown', handleKeydown)
  if (copyTipTimer) clearTimeout(copyTipTimer)
})

watch(
  () => props.enterAction,
  async (enterAction: any) => {
    let imageLoaded = false
    if (enterAction.type === 'files' && enterAction.payload?.[0]?.path) {
      imageLoaded = loadImageFromPath(enterAction.payload[0].path)
    } else if (enterAction.type === 'img' && typeof enterAction.payload === 'string') {
      imageLoaded = loadImageFromBase64(enterAction.payload)
    }

    if (imageLoaded && hasCredentials.value) await recognize()
  },
  { immediate: true }
)
</script>

<template>
  <div class="ocr">
    <div class="ocr-toolbar">
      <button @click="handleOpenDialog" :disabled="isRecognizing">选择图片</button>
      <button @click="recognize" :disabled="!imagePreview || isRecognizing">识别</button>
      <button type="button" class="ocr-settings-button" :disabled="isRecognizing" @click="openSettings()">设置</button>
      <span class="ocr-config-summary">
        {{ selectedServiceLabel }} · {{ selectedLanguageLabel }}
        <em v-if="!hasCredentials">未配置密钥</em>
      </span>
      <span class="ocr-format-hint">支持 JPG、JPEG、PNG、BMP；可粘贴或拖入图片</span>
    </div>

    <div class="ocr-content">
      <div class="ocr-panel ocr-panel-left">
        <div class="ocr-panel-title">图片</div>
        <div class="ocr-panel-body">
          <img v-if="imagePreview" :src="imagePreview" alt="预览" />
          <div v-else class="ocr-placeholder">请选择、粘贴或拖入图片</div>
        </div>
      </div>
      <div class="ocr-panel ocr-panel-right">
        <div class="ocr-panel-title">
          <span>识别结果</span>
          <span v-if="ocrResult.status !== 'idle'" :class="statusClass(ocrResult.status)">
            {{ statusLabel(ocrResult.status) }}
          </span>
        </div>
        <div class="ocr-panel-body">
          <div v-if="ocrResult.status === 'recognizing'" class="ocr-loading">正在调用百度 OCR...</div>
          <pre v-else-if="ocrResult.text">{{ ocrResult.text }}</pre>
          <div v-else-if="ocrResult.error" class="ocr-error">{{ ocrResult.error }}</div>
          <div v-else class="ocr-placeholder">
            {{ hasCredentials ? '等待识别' : '填写百度 OCR 参数后开始识别' }}
          </div>
        </div>
        <div v-if="ocrResult.text" class="ocr-result-actions">
          <button @click="handleCopy(ocrResult.text)">复制</button>
          <button @click="handleSave(ocrResult.text)">保存</button>
        </div>
      </div>
    </div>

    <div v-if="settingsOpen" class="ocr-modal-backdrop" @mousedown.self="closeSettings">
      <form class="ocr-settings-modal" role="dialog" aria-modal="true" aria-labelledby="ocr-settings-title" @submit.prevent="saveSettings">
        <header class="ocr-modal-header">
          <div>
            <h2 id="ocr-settings-title">百度 OCR 设置</h2>
            <p>选择识别服务并填写百度应用凭证</p>
          </div>
          <button type="button" class="ocr-modal-close" aria-label="关闭设置" @click="closeSettings">×</button>
        </header>

        <div class="ocr-modal-body">
          <label class="ocr-field">
            <span>识别服务</span>
            <select v-model="settingsDraft.serviceType">
              <option v-for="option in serviceOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>
          <p class="ocr-service-hint">
            {{ settingsDraft.serviceType === 'accurate_basic' ? '精度更高，调用额度和计费以百度控制台为准。' : '适合常规图片文字识别，响应速度更快。' }}
          </p>

          <label class="ocr-field">
            <span>API Key</span>
            <input
              v-model="settingsDraft.apiKey"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="请输入百度应用 API Key"
              @input="handleCredentialInput"
            />
          </label>

          <label class="ocr-field">
            <span>Secret Key</span>
            <div class="ocr-secret-input">
              <input
                v-model="settingsDraft.secretKey"
                :type="showSecret ? 'text' : 'password'"
                autocomplete="off"
                spellcheck="false"
                placeholder="请输入百度应用 Secret Key"
                @input="handleCredentialInput"
              />
              <button type="button" @click="showSecret = !showSecret">{{ showSecret ? '隐藏' : '显示' }}</button>
            </div>
          </label>

          <div class="ocr-settings-row">
            <label class="ocr-field">
              <span>识别语言</span>
              <select v-model="settingsDraft.languageType">
                <option v-for="option in languageOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </label>

            <label class="ocr-checkbox">
              <input v-model="settingsDraft.detectDirection" type="checkbox" />
              <span>检测图片方向</span>
            </label>
          </div>

          <div class="ocr-config-note">
            <span>密钥仅保留在当前插件会话内，不会写入本地存储。</span>
            <button type="button" class="ocr-doc-link" @click="openBaiduDocs">查看百度 OCR 文档</button>
          </div>
          <div v-if="configError" class="ocr-config-error">{{ configError }}</div>
        </div>

        <footer class="ocr-modal-footer">
          <button type="button" class="ocr-button-secondary" @click="closeSettings">取消</button>
          <button type="submit">保存设置</button>
        </footer>
      </form>
    </div>

    <Transition name="ocr-tip">
      <div v-if="copyTipVisible" class="ocr-copy-tip" role="status">已复制到剪贴板</div>
    </Transition>
  </div>
</template>

<style>
.ocr {
  padding: 16px;
  box-sizing: border-box;
  height: 100vh;
  display: flex;
  flex-direction: column;
  user-select: none;
}

.ocr-toolbar,
.ocr-secret-input,
.ocr-checkbox,
.ocr-settings-row,
.ocr-config-note,
.ocr-modal-header,
.ocr-modal-footer {
  display: flex;
  align-items: center;
}

.ocr-doc-link,
.ocr-secret-input button,
.ocr-modal-close {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--blue);
  line-height: 1.5;
}

.ocr-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.ocr-field > span,
.ocr-checkbox span {
  color: #666;
  font-size: 12px;
}

.ocr-field input,
.ocr-field select {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 9px;
  border: 1px solid #ccd2d9;
  border-radius: 5px;
  outline: none;
  background: #fff;
  color: #303133;
  font-size: 12px;
}

.ocr-field input:focus,
.ocr-field select:focus {
  border-color: var(--blue);
}

.ocr-secret-input {
  position: relative;
}

.ocr-secret-input input {
  padding-right: 42px;
}

.ocr-secret-input button {
  position: absolute;
  right: 9px;
  font-size: 12px;
}

.ocr-checkbox {
  height: 32px;
  gap: 5px;
  white-space: nowrap;
}

.ocr-checkbox input {
  margin: 0;
}

.ocr-toolbar {
  gap: 10px;
  margin-bottom: 12px;
  min-width: 0;
  flex-shrink: 0;
}

.ocr-toolbar button {
  height: 34px;
  padding: 0 16px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 34px;
  white-space: nowrap;
  flex: 0 0 auto;
}

.ocr-settings-button {
  background: #69717c;
}

.ocr-toolbar .ocr-config-summary,
.ocr-toolbar .ocr-format-hint {
  color: #888;
  font-size: 12px;
}

.ocr-config-summary {
  white-space: nowrap;
  flex: 0 0 auto;
}

.ocr-config-summary em {
  margin-left: 6px;
  color: #f44336;
  font-style: normal;
}

.ocr-format-hint {
  margin-left: auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  flex: 1;
  flex-direction: column;
  overflow: hidden;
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
  color: #888;
}

.ocr-status-success {
  color: #4caf50;
}

.ocr-status-fail {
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
  font-family: Consolas, monospace;
  font-size: 14px;
  line-height: 1.6;
  text-align: left;
  align-self: flex-start;
  user-select: text;
}

.ocr-placeholder,
.ocr-loading,
.ocr-error {
  font-size: 14px;
}

.ocr-placeholder {
  color: #bbb;
}

.ocr-loading {
  color: #888;
}

.ocr-error {
  color: #f44336;
  text-align: center;
  user-select: text;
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

.ocr-copy-tip {
  position: fixed;
  top: 20px;
  left: 50%;
  z-index: 1200;
  padding: 8px 15px;
  border-radius: 6px;
  background: rgba(35, 38, 43, 0.92);
  color: #fff;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
  font-size: 13px;
  pointer-events: none;
  transform: translateX(-50%);
}

.ocr-tip-enter-active,
.ocr-tip-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}

.ocr-tip-enter-from,
.ocr-tip-leave-to {
  opacity: 0;
  transform: translate(-50%, -6px);
}

.ocr-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: rgba(20, 24, 30, 0.55);
  backdrop-filter: blur(2px);
}

.ocr-settings-modal {
  width: min(520px, 100%);
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #d7dce2;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.24);
}

.ocr-modal-header {
  justify-content: space-between;
  padding: 15px 18px;
  border-bottom: 1px solid #e7e9ed;
}

.ocr-modal-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.ocr-modal-header p {
  margin: 4px 0 0;
  color: #888;
  font-size: 12px;
}

.ocr-modal-close {
  width: 28px;
  height: 28px;
  color: #888;
  font-size: 24px;
  line-height: 1;
}

.ocr-modal-body {
  flex: 1;
  min-height: 0;
  padding: 16px 18px;
  overflow: auto;
}

.ocr-modal-body > .ocr-field + .ocr-field {
  margin-top: 13px;
}

.ocr-service-hint {
  margin: 6px 0 13px;
  color: #888;
  font-size: 12px;
}

.ocr-settings-row {
  gap: 16px;
  margin-top: 13px;
  align-items: flex-end;
}

.ocr-settings-row .ocr-field {
  flex: 1;
}

.ocr-config-note {
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  color: #888;
  font-size: 12px;
}

.ocr-config-error {
  margin-top: 8px;
  color: #f44336;
  font-size: 12px;
}

.ocr-modal-footer {
  justify-content: flex-end;
  gap: 9px;
  padding: 11px 18px;
  border-top: 1px solid #e7e9ed;
  background: #f8f9fa;
}

.ocr-modal-footer button {
  min-width: 76px;
  padding: 0 16px;
  border-radius: 5px;
  font-size: 13px;
}

.ocr-modal-footer .ocr-button-secondary {
  border: 1px solid #ccd2d9;
  background: #fff;
  color: #555;
}

@media (max-width: 720px) {
  .ocr-format-hint {
    display: none;
  }
}

@media (prefers-color-scheme: dark) {
  .ocr-field > span,
  .ocr-checkbox span {
    color: #bbb;
  }

  .ocr-field input,
  .ocr-field select {
    border-color: #5b6067;
    background: #25272a;
    color: #fff;
  }

  .ocr-settings-modal {
    border-color: #555;
    background: #303236;
  }

  .ocr-modal-header,
  .ocr-modal-footer {
    border-color: #555;
  }

  .ocr-modal-footer {
    background: #292b2e;
  }

  .ocr-modal-footer .ocr-button-secondary {
    border-color: #5b6067;
    background: #3a3d41;
    color: #eee;
  }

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
