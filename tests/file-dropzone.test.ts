import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const homeSource = readFileSync(
  new URL('../web/views/Home/index.tsx', import.meta.url),
  'utf8',
)
const zhCNSource = readFileSync(
  new URL('../web/i18n/locales/zh-CN.ts', import.meta.url),
  'utf8',
)
const zhTWSource = readFileSync(
  new URL('../web/i18n/locales/zh-TW.ts', import.meta.url),
  'utf8',
)
const enSource = readFileSync(
  new URL('../web/i18n/locales/en.ts', import.meta.url),
  'utf8',
)

test('file share area supports both click selection and drag-and-drop upload', () => {
  expect(homeSource).toContain('const addFiles =')
  expect(homeSource).toContain('const handleFileDrop =')
  expect(homeSource).toContain('const handleFileDragOver =')
  expect(homeSource).toContain('const handleFileDragLeave =')
  expect(homeSource).toContain('const handleFileKeyDown =')
  expect(homeSource).toContain('hasDroppedFolder')
  expect(homeSource).toContain('onDrop={handleFileDrop}')
  expect(homeSource).toContain('onDragOver={handleFileDragOver}')
  expect(homeSource).toContain('onDragLeave={handleFileDragLeave}')
  expect(homeSource).toContain('onKeyDown={handleFileKeyDown}')
  expect(homeSource).toContain('<label')
  expect(homeSource).toContain('type="file"')
  expect(homeSource).toContain('fileInputRef.current?.click()')
  expect(homeSource).toContain('addFiles(dropped)')
  expect(homeSource).toContain("i18n.t('hk.dropHint')")
  expect(homeSource).toContain("i18n.t('hk.maxSize', { size: MAX_SIZE })")
  expect(homeSource).toContain("i18n.t('home.folderUploadNotSupported')")
})

test('home leads with file sending and keeps text as a secondary mode', () => {
  expect(homeSource).toContain('class={`hk-dropzone')
  expect(homeSource).toContain('checked={textMode}')
  expect(homeSource).toContain("i18n.t('hk.textOnly')")
  expect(homeSource).toContain('<textarea')
})

test('burn-after-reading and share password stay visible next to the send button', () => {
  expect(homeSource).toContain("i18n.t('home.burnAfterRead')")
  expect(homeSource).toContain("i18n.t('hk.setPassword')")
  expect(homeSource).toContain('autoComplete="new-password"')
  expect(homeSource).toContain('password: encrypt ? password')
})

test('file share dropzone copy is translated', () => {
  expect(zhCNSource).toContain("dropFileHint: '拖拽文件到这里，或点击选择文件'")
  expect(zhCNSource).toContain("dropFileSubHint: '支持拖入上传和点击上传'")
  expect(zhCNSource).toContain(
    "folderUploadNotSupported: '暂不支持上传文件夹，请选择单个文件'",
  )
  expect(zhTWSource).toContain("dropFileHint: '拖拽檔案到這裡，或點擊選擇檔案'")
  expect(zhTWSource).toContain("dropFileSubHint: '支援拖入上傳和點擊上傳'")
  expect(zhTWSource).toContain(
    "folderUploadNotSupported: '暫不支援上傳資料夾，請選擇單個檔案'",
  )
  expect(enSource).toContain(
    "dropFileHint: 'Drop a file here, or click to choose'",
  )
  expect(enSource).toContain(
    "dropFileSubHint: 'Supports drag-and-drop and click upload'",
  )
  expect(enSource).toContain('folderUploadNotSupported:')
  expect(enSource).toContain(
    "'Folder upload is not supported. Please choose a single file.'",
  )
})

test('send and receive live in separate tabs', () => {
  expect(homeSource).toContain('role="tablist"')
  expect(homeSource).toContain('aria-controls="hk-panel-send"')
  expect(homeSource).toContain('aria-controls="hk-panel-receive"')
  expect(homeSource).toContain("i18n.t('hk.tabSend')")
  expect(homeSource).toContain("i18n.t('hk.tabReceive')")
})

test('pasting a file or screenshot anywhere selects it for sending', () => {
  expect(homeSource).toContain("document.addEventListener('paste', onPaste)")
  expect(homeSource).toContain('addFiles(pastedFiles.map(normalizePastedFile))')
  expect(homeSource).toContain("i18n.t('hk.pasteHint', { key: PASTE_KEY })")
})

test('several files can be added and are zipped into one share', () => {
  expect(homeSource).toContain('multiple')
  expect(homeSource).toContain("i18n.t('hk.addMore')")
  expect(homeSource).toContain('zipSync(entries')
  expect(homeSource).toContain('removeFileAt(index)')
})

test('home has a Chinese/English switch', () => {
  expect(homeSource).toContain("i18n.setLocale(isZh ? 'en' : 'zh-CN')")
})
