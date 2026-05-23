# ocr-ztools

基于 [PaddleOCR.js](https://github.com/PaddlePaddle/PaddleOCR) 的 ZTools OCR 文字识别插件，浏览器端本地推理，无需联网。

## 功能

- 图片文字识别（OCR），基于 PaddleOCR PP-OCRv5 模型
- 支持选择图片、粘贴图片、拖入图片
- 浏览器端本地推理，基于 ONNX Runtime Web，无需联网
- 识别结果支持复制和保存为文件

## 触发方式

| 指令 | 说明 |
|------|------|
| `OCR` / `文字识别` | 打开 OCR 界面 |
| 剪贴板图片 | 识别图片文字 |
| 拖入图片文件 | 识别图片文字 |

## 项目结构

```
├── plugin.json           # 插件配置
├── preload/              # Preload 脚本
│   ├── package.json
│   └── services.js       # Node.js 能力（文件读写）
├── public/
│   └── logo.png          # 插件图标
├── src/
│   ├── main.ts
│   ├── main.css
│   ├── App.vue
│   ├── env.d.ts
│   └── Ocr/
│       └── index.vue     # OCR 主界面
├── vite.config.js
├── tsconfig.json
└── package.json
```

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
```

## 技术栈

- Vue 3 + TypeScript + Vite
- [@paddleocr/paddleocr-js](https://www.npmjs.com/package/@paddleocr/paddleocr-js) — 浏览器端 OCR SDK
- ONNX Runtime Web — WebGPU / WASM 推理后端