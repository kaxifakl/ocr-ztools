const fs = require('node:fs')
const path = require('node:path')
const https = require('node:https')

const BAIDU_TOKEN_URL = 'https://aip.baidubce.com/oauth/2.0/token'
const BAIDU_OCR_URLS = Object.freeze({
  general_basic: 'https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic',
  accurate_basic: 'https://aip.baidubce.com/rest/2.0/ocr/v1/accurate_basic'
})
const MAX_ENCODED_IMAGE_SIZE = 8 * 1024 * 1024
const SUPPORTED_IMAGE_TYPES = new Set(['jpg', 'jpeg', 'png', 'bmp'])

let tokenCache = null

function requestJson(url, options = {}) {
  const body = options.body || ''

  return new Promise((resolve, reject) => {
    const request = https.request(url, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...options.headers,
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
      },
      timeout: 60000
    }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('error', reject)
      response.on('end', () => {
        const responseText = Buffer.concat(chunks).toString('utf-8')
        let data

        try {
          data = JSON.parse(responseText)
        } catch {
          reject(new Error('百度 OCR 返回了无法解析的响应'))
          return
        }

        const statusCode = response.statusCode || 0
        if (statusCode < 200 || statusCode >= 300) {
          const message = data.error_description || data.error_msg || `HTTP ${statusCode}`
          reject(new Error(`百度 OCR 请求失败：${message}`))
          return
        }

        resolve(data)
      })
    })

    request.on('timeout', () => request.destroy(new Error('百度 OCR 请求超时，请检查网络后重试')))
    request.on('error', reject)
    if (body) request.write(body)
    request.end()
  })
}

async function getAccessToken(apiKey, secretKey, forceRefresh = false) {
  const now = Date.now()
  if (
    !forceRefresh &&
    tokenCache &&
    tokenCache.apiKey === apiKey &&
    tokenCache.secretKey === secretKey &&
    tokenCache.expiresAt > now
  ) {
    return tokenCache.accessToken
  }

  const tokenUrl = new URL(BAIDU_TOKEN_URL)
  tokenUrl.search = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: apiKey,
    client_secret: secretKey
  }).toString()

  const data = await requestJson(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  })

  if (!data.access_token) {
    const message = data.error_description || data.error || '未获取到 Access Token'
    throw new Error(`百度 OCR 鉴权失败：${message}`)
  }

  const expiresIn = Number(data.expires_in) || 2592000
  tokenCache = {
    apiKey,
    secretKey,
    accessToken: data.access_token,
    expiresAt: now + Math.max(expiresIn - 60, 60) * 1000
  }
  return tokenCache.accessToken
}

function extractImageBase64(image) {
  if (typeof image !== 'string' || !image.trim()) {
    throw new Error('图片数据为空')
  }

  const dataUrlMatch = /^data:image\/([^;,]+);base64,(.+)$/is.exec(image)
  if (dataUrlMatch) {
    const imageType = dataUrlMatch[1].toLowerCase()
    if (!SUPPORTED_IMAGE_TYPES.has(imageType)) {
      throw new Error('百度 OCR 仅支持 JPG、JPEG、PNG、BMP 图片')
    }
    return dataUrlMatch[2].replace(/\s/g, '')
  }

  return image.replace(/\s/g, '')
}

function getBaiduErrorMessage(data) {
  const friendlyMessages = {
    6: '当前应用没有该 OCR 接口权限',
    17: '今日调用量已用完',
    18: '请求过于频繁，请稍后重试',
    19: '调用总量已用完',
    110: 'Access Token 无效',
    111: 'Access Token 已过期',
    216200: '图片数据无效',
    216201: '图片格式错误',
    216202: '图片大小不符合接口要求'
  }
  return friendlyMessages[data.error_code] || data.error_msg || '未知错误'
}

async function requestBaiduOcr(accessToken, imageBase64, serviceType, languageType, detectDirection) {
  const body = new URLSearchParams({
    image: imageBase64,
    language_type: languageType,
    detect_direction: String(detectDirection)
  }).toString()

  if (Buffer.byteLength(body) > MAX_ENCODED_IMAGE_SIZE) {
    throw new Error('图片编码后超过百度 OCR 的 8 MB 限制，请压缩后重试')
  }

  const serviceUrl = BAIDU_OCR_URLS[serviceType]
  if (!serviceUrl) throw new Error('不支持的百度 OCR 服务类型')

  const ocrUrl = new URL(serviceUrl)
  ocrUrl.searchParams.set('access_token', accessToken)
  return requestJson(ocrUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  })
}

async function baiduOcr(options) {
  const safeOptions = options || {}
  const apiKey = String(safeOptions.apiKey || '').trim()
  const secretKey = String(safeOptions.secretKey || '').trim()
  const serviceType = String(safeOptions.serviceType || 'general_basic')
  const languageType = String(safeOptions.languageType || 'CHN_ENG')
  const detectDirection = safeOptions.detectDirection !== false

  if (!apiKey || !secretKey) {
    throw new Error('请填写百度 OCR 的 API Key 和 Secret Key')
  }

  const imageBase64 = extractImageBase64(safeOptions.image)
  let accessToken = await getAccessToken(apiKey, secretKey)
  let data = await requestBaiduOcr(accessToken, imageBase64, serviceType, languageType, detectDirection)

  if (data.error_code === 110 || data.error_code === 111) {
    accessToken = await getAccessToken(apiKey, secretKey, true)
    data = await requestBaiduOcr(accessToken, imageBase64, serviceType, languageType, detectDirection)
  }

  if (data.error_code) {
    throw new Error(`百度 OCR 识别失败（${data.error_code}）：${getBaiduErrorMessage(data)}`)
  }

  const words = Array.isArray(data.words_result)
    ? data.words_result.map((item) => item.words).filter(Boolean)
    : []

  return {
    words,
    logId: data.log_id ? String(data.log_id) : undefined
  }
}

window.services = {
  writeTextFile(text) {
    const filePath = path.join(window.ztools.getPath('downloads'), Date.now().toString() + '.txt')
    fs.writeFileSync(filePath, text, { encoding: 'utf-8' })
    return filePath
  },
  readFileAsBase64(filePath) {
    const ext = path.extname(filePath).toLowerCase().substring(1)
    const mimeMap = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      bmp: 'image/bmp'
    }
    const mime = mimeMap[ext]
    if (!mime) throw new Error('百度 OCR 仅支持 JPG、JPEG、PNG、BMP 图片')
    const buffer = fs.readFileSync(filePath)
    return 'data:' + mime + ';base64,' + buffer.toString('base64')
  },
  baiduOcr
}
