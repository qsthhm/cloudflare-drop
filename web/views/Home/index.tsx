import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { observer } from 'mobx-react-lite'
import dayjs from 'dayjs'
import QrCode from 'qrcode-svg'
import type { AxiosProgressEvent } from 'axios'
import { zipSync } from 'fflate'

import {
  decryptPlainText,
  fetchFile,
  fetchPlainText,
  fetchSharedBlob,
  resolveFileByCode,
  uploadFile,
} from '../../api'
import { copyToClipboard } from '../../common.ts'
import { mapError } from '../../helpers'
import { useTranslation } from '../../i18n'
import { Logo } from '../../components/Logo'
import {
  historyApi,
  historyState,
  type ShareType,
} from './components/History.tsx'
import { extractShareCodeDigits } from './components/codeInput'
import { hasDroppedFolder } from './fileDrop'
import './home.css'

const envMax = Number.parseInt(import.meta.env.SHARE_MAX_SIZE_IN_MB, 10)
const MAX_SIZE = Number.isNaN(envMax) || envMax <= 0 ? 10 : envMax
const MAX_BYTES = MAX_SIZE * 1000 * 1000
const CODE_LENGTH = 6
const TEXT_TYPE = 'plain/string'

type ResolvedShare = FileType & { token: string }
type SentShare = FileUploadedType & { isFile: boolean; isEphemeral: boolean }
type Toast = { type: 'success' | 'error'; text: string } | null

/* ---------- icons ---------- */

function UploadIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 15V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  )
}

function FileIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </svg>
  )
}

function TextIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 6h14" />
      <path d="M5 12h14" />
      <path d="M5 18h9" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

function HistoryIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M8 6h12M8 12h12M8 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3.4"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function WarnIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2.5c.6 0 1.1.3 1.4.8l8.6 15c.6 1-.1 2.2-1.3 2.2H3.3c-1.2 0-1.9-1.2-1.3-2.2l8.6-15c.3-.5.8-.8 1.4-.8zm0 6.2c-.6 0-1 .4-1 1v4.8c0 .6.4 1 1 1s1-.4 1-1V9.7c0-.6-.4-1-1-1zm0 9.8a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z" />
    </svg>
  )
}

/* ---------- helpers ---------- */

function formatSize(bytes: number) {
  if (!(bytes >= 0)) return ''
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(1)} KB`
  if (bytes < 1000 * 1000 * 1000)
    return `${(bytes / 1000 / 1000).toFixed(1)} MB`
  return `${(bytes / 1000 / 1000 / 1000).toFixed(2)} GB`
}

function shareUrlFor(code: string) {
  return `${window.location.origin}/?code=${code}`
}

async function zipFiles(list: File[]) {
  const entries: Record<string, Uint8Array> = {}
  const used = new Set<string>()
  for (const item of list) {
    let name = item.name || 'file'
    if (used.has(name)) {
      const dot = name.lastIndexOf('.')
      const base = dot > 0 ? name.slice(0, dot) : name
      const ext = dot > 0 ? name.slice(dot) : ''
      let index = 2
      while (used.has(`${base} (${index})${ext}`)) index += 1
      name = `${base} (${index})${ext}`
    }
    used.add(name)
    entries[name] = new Uint8Array(await item.arrayBuffer())
  }
  // Store only: most shared files (images, PDFs, archives) are already compressed.
  const zipped = zipSync(entries, { level: 0 })
  return new File(
    [zipped],
    `hiklink-${dayjs().format('YYYYMMDD-HHmmss')}.zip`,
    {
      type: 'application/zip',
    },
  )
}

function hasShareCodeParam(value: string) {
  return /[?&]code=\d{6}(?!\d)/.test(value)
}

function normalizePastedFile(file: File) {
  const generic =
    !file.name || /^image\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name)
  if (!generic) return file
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')
  const name = `paste-${dayjs().format('YYYYMMDD-HHmmss')}.${ext}`
  return new File([file], name, { type: file.type, lastModified: Date.now() })
}

function isEditableTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  return (
    el.isContentEditable ||
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT'
  )
}

const PASTE_KEY =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? '⌘V'
    : 'Ctrl+V'

const HAS_FINE_POINTER =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: fine)').matches

function clearCodeParam() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('code')) return
  url.searchParams.delete('code')
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

/* ---------- history drawer ---------- */

const HistoryDrawer = observer(function HistoryDrawer({
  onClose,
  onOpenCode,
}: {
  onClose: () => void
  onOpenCode: (code: string) => void
}) {
  const i18n = useTranslation()
  const [tab, setTab] = useState<'shared' | 'received'>('shared')
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [])

  const list: ShareType[] =
    tab === 'shared' ? historyState.sharedList : historyState.receivedList

  return (
    <div
      class="hk-drawer-mask"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside
        class="hk-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hk-history-title"
      >
        <div class="hk-drawer-head">
          <h2 id="hk-history-title" class="hk-drawer-title">
            {i18n.t('hk.history')}
          </h2>
          <button
            ref={closeRef}
            type="button"
            class="hk-btn hk-btn-icon"
            aria-label={i18n.t('hk.close')}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
        <div class="hk-drawer-body">
          <div class="hk-segmented" role="group">
            <button
              type="button"
              aria-pressed={tab === 'shared'}
              onClick={() => setTab('shared')}
            >
              {i18n.t('hk.historyShared')}
            </button>
            <button
              type="button"
              aria-pressed={tab === 'received'}
              onClick={() => setTab('received')}
            >
              {i18n.t('hk.historyReceived')}
            </button>
          </div>
          {list.length === 0 ? (
            <p class="hk-muted hk-empty">{i18n.t('hk.historyEmpty')}</p>
          ) : (
            <ul class="hk-history-list">
              {list.map((item) => (
                <li class="hk-history-item" key={item.id}>
                  <button
                    type="button"
                    class="hk-history-open"
                    onClick={() => onOpenCode(item.code)}
                  >
                    <span class="hk-type-icon">
                      {item.file ? (
                        <FileIcon size={18} />
                      ) : (
                        <TextIcon size={18} />
                      )}
                    </span>
                    <span class="hk-file-meta">
                      <span class="hk-history-code">{item.code}</span>
                      <span class="hk-muted">{dayjs(item.date).fromNow()}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="hk-btn hk-btn-icon"
                    aria-label={`${i18n.t('hk.deleteRecord')} ${item.code}`}
                    onClick={() => historyApi.remove(item.id)}
                  >
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p class="hk-muted" style={{ margin: 0 }}>
            {i18n.t('hk.historyLocal')}
          </p>
        </div>
      </aside>
    </div>
  )
})

/* ---------- page ---------- */

export const HomeMain = observer(function HomeMain() {
  const i18n = useTranslation()

  // toast
  const [toast, setToast] = useState<Toast>(null)
  const toastTimer = useRef(0)
  const showToast = (type: 'success' | 'error', text: string) => {
    clearTimeout(toastTimer.current)
    setToast({ type, text })
    toastTimer.current = window.setTimeout(() => setToast(null), 3000)
  }
  const showError = (text: string) => showToast('error', text)

  // send
  const [textMode, setTextMode] = useState(false)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const filesRef = useRef<File[]>([])
  filesRef.current = files
  const [isFileDragging, setFileDragging] = useState(false)
  const [duration, setDuration] = useState('')
  const [isEphemeral, setEphemeral] = useState(false)
  const [encrypt, setEncrypt] = useState(false)
  const [password, setPassword] = useState('')
  const [sending, setSending] = useState<
    null | 'packing' | 'encrypting' | number
  >(null)
  const [sent, setSent] = useState<SentShare | null>(null)
  const [copied, setCopied] = useState('')
  const copiedTimer = useRef(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // receive
  const [code, setCode] = useState('')
  const [codeFocus, setCodeFocus] = useState(false)
  const [resolving, setResolving] = useState(false)
  const resolvingCode = useRef<string | null>(null)
  const codeInputRef = useRef<HTMLInputElement | null>(null)
  const [share, setShare] = useState<ResolvedShare | null>(null)
  const [textContent, setTextContent] = useState<string | null>(null)
  const [recvPassword, setRecvPassword] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null)
  const [downloaded, setDownloaded] = useState(false)
  const encryptedTextCache = useRef<Blob | null>(null)
  const encryptedFileCache = useRef<Blob | null>(null)

  const [historyOpen, setHistoryOpen] = useState(false)
  const [tab, setTab] = useState<'send' | 'receive'>(() =>
    hasShareCodeParam(window.location.search) ? 'receive' : 'send',
  )
  const sendTabRef = useRef<HTMLButtonElement | null>(null)
  const receiveTabRef = useRef<HTMLButtonElement | null>(null)

  const switchTab = (next: 'send' | 'receive', focusTab = false) => {
    setTab(next)
    if (focusTab) {
      ;(next === 'send' ? sendTabRef : receiveTabRef).current?.focus()
    }
    if (next === 'receive' && HAS_FINE_POINTER && !focusTab) {
      window.setTimeout(() => codeInputRef.current?.focus(), 0)
    }
  }

  const handleTabKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      switchTab(tab === 'send' ? 'receive' : 'send', true)
    } else if (event.key === 'Home') {
      event.preventDefault()
      switchTab('send', true)
    } else if (event.key === 'End') {
      event.preventDefault()
      switchTab('receive', true)
    }
  }

  /* ----- copy ----- */
  const handleCopy = (key: string, value: string) => {
    copyToClipboard(value)
      .then(() => {
        clearTimeout(copiedTimer.current)
        setCopied(key)
        copiedTimer.current = window.setTimeout(() => setCopied(''), 1500)
      })
      .catch(() => showError(i18n.t('common.copyFailed')))
  }

  /* ----- send ----- */
  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0) return false
    const next = [...filesRef.current]
    let total = next.reduce((sum, item) => sum + item.size, 0)
    let rejected = false
    for (const item of incoming) {
      if (total + item.size > MAX_BYTES) {
        rejected = true
        continue
      }
      next.push(item)
      total += item.size
    }
    if (rejected) showError(i18n.t('hk.totalTooLarge', { size: MAX_SIZE }))
    filesRef.current = next
    setFiles(next)
    return !rejected
  }

  const handleFileChange = (event: Event) => {
    const target = event.target as HTMLInputElement
    addFiles(Array.from(target.files ?? []))
    // Reset so the same file can be picked again after removing it.
    target.value = ''
  }

  const handleFileDragOver = (event: DragEvent) => {
    event.preventDefault()
    if (hasDroppedFolder(event.dataTransfer)) {
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'
      setFileDragging(false)
      return
    }
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    setFileDragging(true)
  }

  const handleFileDragLeave = (event: DragEvent) => {
    event.preventDefault()
    setFileDragging(false)
  }

  const handleFileDrop = (event: DragEvent) => {
    event.preventDefault()
    setFileDragging(false)
    if (hasDroppedFolder(event.dataTransfer)) {
      showError(i18n.t('home.folderUploadNotSupported'))
      return
    }
    const dropped = Array.from(event.dataTransfer?.files ?? [])
    if (dropped.length > 0) addFiles(dropped)
  }

  const handleFileKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    fileInputRef.current?.click()
  }

  const removeFileAt = (index: number) => {
    const next = filesRef.current.filter(
      (_item, position) => position !== index,
    )
    filesRef.current = next
    setFiles(next)
  }

  const clearFiles = () => {
    filesRef.current = []
    setFiles([])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const totalSize = files.reduce((sum, item) => sum + item.size, 0)

  const canSend =
    sending === null &&
    (textMode ? text.trim().length > 0 : files.length > 0) &&
    (!encrypt || password.length > 0)

  const handleShare = async () => {
    if (!canSend) return
    try {
      let data: Blob
      if (textMode) {
        data = new Blob([text], { type: TEXT_TYPE })
      } else if (files.length === 1) {
        data = files[0]
      } else {
        setSending('packing')
        // Let the "packing" label paint before the synchronous zip runs.
        await new Promise((resolve) => window.setTimeout(resolve, 30))
        data = await zipFiles(files)
      }
      setSending(encrypt ? 'encrypting' : 0)
      const uploaded = await uploadFile(
        {
          data,
          isEphemeral,
          duration,
          password: encrypt ? password : '',
        },
        (event: AxiosProgressEvent) => {
          setSending(Math.round((event.progress ?? 0) * 100))
        },
      )
      if (!uploaded.result || !uploaded.data) {
        showError(mapError(uploaded.message))
        return
      }
      historyApi.insertShared(uploaded.data.code, !textMode)
      setSent({ ...uploaded.data, isFile: !textMode, isEphemeral })
    } catch (e) {
      showError(mapError(e))
    } finally {
      setSending(null)
    }
  }

  const resetSend = () => {
    setSent(null)
    setText('')
    clearFiles()
    setPassword('')
    setEncrypt(false)
    setEphemeral(false)
    setDuration('')
    setTextMode(false)
  }

  /* ----- receive ----- */
  const resetReceive = () => {
    setShare(null)
    setCode('')
    setTextContent(null)
    setRecvPassword('')
    setDownloadProgress(null)
    setDownloaded(false)
    encryptedTextCache.current = null
    encryptedFileCache.current = null
    clearCodeParam()
  }

  const handleResolve = async (value: string) => {
    if (value.length !== CODE_LENGTH) return false
    if (resolvingCode.current === value) return false
    resolvingCode.current = value
    setResolving(true)
    try {
      const response = await resolveFileByCode(value)
      if (!response.result || !response.data) {
        showError(mapError(response.message))
        setCode('')
        window.setTimeout(() => codeInputRef.current?.focus(), 0)
        return false
      }
      const data = response.data
      historyApi.insertReceived(data.code, data.type !== TEXT_TYPE)
      encryptedTextCache.current = null
      encryptedFileCache.current = null
      setTextContent(null)
      setRecvPassword('')
      setDownloaded(false)
      setDownloadProgress(null)
      setShare(data)
      if (data.type === TEXT_TYPE && !data.is_encrypted) {
        setTextContent(await fetchPlainText(data.id, '', data.token))
      }
      return true
    } catch (e) {
      showError(mapError(e))
      return false
    } finally {
      resolvingCode.current = null
      setResolving(false)
    }
  }

  const handleCodeInput = (event: Event) => {
    const target = event.target as HTMLInputElement
    const next = extractShareCodeDigits(target.value).slice(0, CODE_LENGTH)
    target.value = next
    setCode(next)
    if (next.length === CODE_LENGTH) handleResolve(next)
  }

  const leaveShare = () => {
    if (share?.is_ephemeral && !window.confirm(i18n.t('hk.burnLeaveConfirm')))
      return false
    resetReceive()
    return true
  }

  const openCodeFromHistory = (value: string) => {
    setHistoryOpen(false)
    setTab('receive')
    if (share && !leaveShare()) return
    setCode(value)
    handleResolve(value)
  }

  /* ----- paste anywhere ----- */
  const handlePaste = (event: ClipboardEvent) => {
    const data = event.clipboardData
    if (!data || historyOpen) return
    const editable = isEditableTarget(event.target)
    const pastedFiles = Array.from(data.files ?? [])
    const hasText = Array.from(data.types ?? []).includes('text/plain')

    // Files (screenshots, files copied in Finder/Explorer) are added to the send list.
    if (pastedFiles.length > 0 && (!editable || !hasText)) {
      if (sending !== null) return
      event.preventDefault()
      if (sent) resetSend()
      setTab('send')
      setTextMode(false)
      addFiles(pastedFiles.map(normalizePastedFile))
      return
    }

    if (editable) return
    const pasted = data.getData('text/plain')
    if (!pasted.trim()) return

    // A share link (or a bare code on the receive tab) opens it.
    const linkCode = hasShareCodeParam(pasted)
      ? extractShareCodeDigits(pasted).slice(0, CODE_LENGTH)
      : ''
    const bareCode =
      tab === 'receive'
        ? extractShareCodeDigits(pasted).slice(0, CODE_LENGTH)
        : ''
    const pastedCode = linkCode || bareCode
    if (pastedCode.length === CODE_LENGTH) {
      event.preventDefault()
      setTab('receive')
      if (share && !leaveShare()) return
      setCode(pastedCode)
      handleResolve(pastedCode)
      return
    }

    // Any other text on the send tab becomes text to send.
    if (tab === 'send' && !sent && sending === null) {
      event.preventDefault()
      setTextMode(true)
      setText((previous) => (previous ? `${previous}\n${pasted}` : pasted))
    }
  }
  const pasteHandlerRef = useRef(handlePaste)
  pasteHandlerRef.current = handlePaste

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => pasteHandlerRef.current(event)
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  useEffect(() => {
    const fromUrl = extractShareCodeDigits(
      new URL(window.location.href).searchParams.get('code') ?? '',
    ).slice(0, CODE_LENGTH)
    if (fromUrl.length === CODE_LENGTH) {
      setCode(fromUrl)
      handleResolve(fromUrl)
    }
    return () => {
      clearTimeout(toastTimer.current)
      clearTimeout(copiedTimer.current)
    }
  }, [])

  const isTextShare = share?.type === TEXT_TYPE
  const locked =
    !!share?.is_encrypted && (isTextShare ? textContent === null : !downloaded)

  const downloadEncryptedFile = async () => {
    if (!share) return
    setDownloadProgress(encryptedFileCache.current ? 100 : 0)
    try {
      const [blob, error] = await fetchFile(
        encryptedFileCache.current,
        share.id,
        recvPassword,
        share.filename,
        share.token,
        (event: AxiosProgressEvent) => {
          const total = event.total || share.size
          if (total > 0)
            setDownloadProgress(
              Math.min(100, Math.round((event.loaded / total) * 100)),
            )
        },
      )
      encryptedFileCache.current = blob
      if (error) showError(i18n.t('fileDialog.decryptFailed'))
      else setDownloaded(true)
    } catch (e) {
      showError(mapError(e))
    } finally {
      setDownloadProgress(null)
    }
  }

  const handleUnlock = async () => {
    if (!share || !recvPassword || unlocking) return
    setUnlocking(true)
    try {
      if (isTextShare) {
        const blob =
          encryptedTextCache.current ??
          (await fetchSharedBlob(share.id, share.token))
        encryptedTextCache.current = blob
        try {
          setTextContent(await decryptPlainText(recvPassword, blob))
        } catch (_e) {
          showError(i18n.t('fileDialog.decryptFailed'))
        }
      } else {
        await downloadEncryptedFile()
      }
    } catch (e) {
      showError(mapError(e))
    } finally {
      setUnlocking(false)
    }
  }

  /* ----- derived view values ----- */
  const sentUrl = sent ? shareUrlFor(sent.code) : ''
  const qrSvg = useMemo(() => {
    if (!sentUrl) return ''
    return new QrCode({
      content: sentUrl,
      padding: 0,
      width: 98,
      height: 98,
      ecl: 'M',
      join: true,
      container: 'svg-viewbox',
      color: '#1f2329',
      background: '#ffffff',
    }).svg()
  }, [sentUrl])

  const deletesText = (due: number | null | undefined) =>
    due
      ? i18n.t('hk.deletesIn', { time: dayjs(due).fromNow() })
      : i18n.t('hk.keptForever')

  const sendingLabel =
    sending === 'packing'
      ? i18n.t('hk.packing')
      : sending === 'encrypting'
        ? i18n.t('hk.preparing')
        : typeof sending === 'number'
          ? i18n.t('hk.uploading', { progress: sending })
          : i18n.t('hk.send')

  const isZh = i18n.locale.startsWith('zh')
  const filesSummary =
    files.length === 1
      ? i18n.t('hk.filesSummaryOne', { size: formatSize(totalSize) })
      : i18n.t('hk.filesSummary', {
          count: files.length,
          size: formatSize(totalSize),
        })

  const digits = code.split('')
  const activeIndex = Math.min(digits.length, CODE_LENGTH - 1)

  const durationOptions: Array<[string, string]> = [
    ['', i18n.t('hk.keepDefault')],
    ['10minute', i18n.t('hk.keep10m')],
    ['1day', i18n.t('hk.keep1d')],
    ['7day', i18n.t('hk.keep7d')],
    ['30day', i18n.t('hk.keep30d')],
    ['999year', i18n.t('hk.keepForever')],
  ]

  const displayName = share
    ? share.is_encrypted && !isTextShare
      ? i18n.t('hk.encryptedFile')
      : share.filename
    : ''

  return (
    <div class="hk-app">
      <header class="hk-header">
        <a href="/" class="hk-home-link" aria-label={i18n.t('hk.home')}>
          <Logo />
        </a>
        <div class="hk-header-actions">
          <button
            type="button"
            class="hk-btn hk-btn-ghost"
            lang={isZh ? 'en' : 'zh-CN'}
            aria-label={i18n.t('hk.switchLanguage')}
            onClick={() => i18n.setLocale(isZh ? 'en' : 'zh-CN')}
          >
            {i18n.t('hk.langToggle')}
          </button>
          <button
            type="button"
            class="hk-btn hk-btn-ghost"
            onClick={() => setHistoryOpen(true)}
          >
            <HistoryIcon />
            {i18n.t('hk.history')}
          </button>
        </div>
      </header>

      <main class="hk-main">
        <div class="hk-column">
          <div
            class="hk-tabs"
            role="tablist"
            aria-label={i18n.t('hk.tabsLabel')}
          >
            <button
              ref={sendTabRef}
              type="button"
              role="tab"
              id="hk-tab-send"
              class="hk-tab"
              aria-selected={tab === 'send'}
              aria-controls="hk-panel-send"
              tabIndex={tab === 'send' ? 0 : -1}
              onClick={() => switchTab('send')}
              onKeyDown={handleTabKeyDown}
            >
              {i18n.t('hk.tabSend')}
            </button>
            <button
              ref={receiveTabRef}
              type="button"
              role="tab"
              id="hk-tab-receive"
              class="hk-tab"
              aria-selected={tab === 'receive'}
              aria-controls="hk-panel-receive"
              tabIndex={tab === 'receive' ? 0 : -1}
              onClick={() => switchTab('receive')}
              onKeyDown={handleTabKeyDown}
            >
              {i18n.t('hk.tabReceive')}
            </button>
          </div>

          {/* ---------- send ---------- */}
          {tab === 'send' && (
            <section
              id="hk-panel-send"
              role="tabpanel"
              aria-labelledby="hk-tab-send"
              class="hk-section"
            >
              <div class="hk-section-head">
                {sent ? (
                  <span />
                ) : (
                  <label class="hk-check">
                    <input
                      type="checkbox"
                      checked={textMode}
                      disabled={sending !== null}
                      onChange={(event) =>
                        setTextMode((event.target as HTMLInputElement).checked)
                      }
                    />
                    {i18n.t('hk.textOnly')}
                  </label>
                )}
                {sent ? (
                  <button
                    type="button"
                    class="hk-btn hk-btn-ghost"
                    onClick={resetSend}
                  >
                    {i18n.t('hk.sendAnother')}
                  </button>
                ) : (
                  !textMode &&
                  files.length > 0 && (
                    <span class="hk-muted">{filesSummary}</span>
                  )
                )}
              </div>

              {!sent && (
                <>
                  {!textMode && files.length === 0 && (
                    <label
                      class={`hk-dropzone${isFileDragging ? ' is-dragging' : ''}`}
                      role="button"
                      tabIndex={0}
                      onDragEnter={handleFileDragOver}
                      onDragOver={handleFileDragOver}
                      onDragLeave={handleFileDragLeave}
                      onDrop={handleFileDrop}
                      onKeyDown={handleFileKeyDown}
                    >
                      <span class="hk-dropzone-icon">
                        <UploadIcon />
                      </span>
                      <span class="hk-dropzone-title">
                        {isFileDragging
                          ? i18n.t('hk.dropActive')
                          : i18n.t('hk.dropHint')}
                      </span>
                      <span class="hk-muted">
                        {i18n.t('hk.maxSize', { size: MAX_SIZE })}
                        {HAS_FINE_POINTER &&
                          ` · ${i18n.t('hk.pasteHint', { key: PASTE_KEY })}`}
                      </span>
                      <input
                        ref={fileInputRef}
                        class="hk-visually-hidden"
                        type="file"
                        multiple
                        tabIndex={-1}
                        onChange={handleFileChange}
                      />
                    </label>
                  )}

                  {!textMode && files.length > 0 && (
                    <div
                      class={`hk-filebox${isFileDragging ? ' is-dragging' : ''}`}
                      onDragEnter={handleFileDragOver}
                      onDragOver={handleFileDragOver}
                      onDragLeave={handleFileDragLeave}
                      onDrop={handleFileDrop}
                    >
                      <ul class="hk-filelist">
                        {files.map((item, index) => (
                          <li
                            class="hk-filelist-row"
                            key={`${item.name}-${item.size}-${index}`}
                          >
                            <span class="hk-type-icon is-sm">
                              <FileIcon size={16} />
                            </span>
                            <span class="hk-file-meta">
                              <span class="hk-ellipsis">{item.name}</span>
                              <span class="hk-muted">
                                {formatSize(item.size)}
                              </span>
                            </span>
                            <button
                              type="button"
                              class="hk-btn hk-btn-icon"
                              aria-label={`${i18n.t('hk.removeFile')} ${item.name}`}
                              disabled={sending !== null}
                              onClick={() => removeFileAt(index)}
                            >
                              <CloseIcon />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div class="hk-filebox-foot">
                        <label
                          class="hk-btn hk-btn-ghost"
                          role="button"
                          tabIndex={0}
                          aria-disabled={sending !== null}
                          onKeyDown={handleFileKeyDown}
                        >
                          <PlusIcon />
                          {i18n.t('hk.addMore')}
                          <input
                            ref={fileInputRef}
                            class="hk-visually-hidden"
                            type="file"
                            multiple
                            tabIndex={-1}
                            disabled={sending !== null}
                            onChange={handleFileChange}
                          />
                        </label>
                        {files.length > 1 && (
                          <span class="hk-muted">{i18n.t('hk.zipNote')}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {textMode && (
                    <textarea
                      class="hk-textarea"
                      aria-label={i18n.t('hk.sendText')}
                      placeholder={i18n.t('hk.textPlaceholder')}
                      value={text}
                      onInput={(event) =>
                        setText((event.target as HTMLTextAreaElement).value)
                      }
                    />
                  )}

                  <div class="hk-options">
                    <label class="hk-inline">
                      <span class="hk-label">{i18n.t('hk.keep')}</span>
                      <select
                        class="hk-select"
                        value={duration}
                        onChange={(event) =>
                          setDuration((event.target as HTMLSelectElement).value)
                        }
                      >
                        {durationOptions.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label class="hk-check">
                      <input
                        type="checkbox"
                        checked={isEphemeral}
                        onChange={(event) =>
                          setEphemeral(
                            (event.target as HTMLInputElement).checked,
                          )
                        }
                      />
                      {i18n.t('home.burnAfterRead')}
                    </label>
                    <label class="hk-check">
                      <input
                        type="checkbox"
                        checked={encrypt}
                        onChange={(event) =>
                          setEncrypt((event.target as HTMLInputElement).checked)
                        }
                      />
                      {i18n.t('hk.setPassword')}
                    </label>
                  </div>

                  {encrypt && (
                    <div class="hk-stack-4">
                      <div class="hk-input-wrap">
                        <LockIcon />
                        <input
                          class="hk-input"
                          type="password"
                          name="share-password"
                          autoComplete="new-password"
                          data-lpignore="true"
                          data-bwignore="true"
                          aria-label={i18n.t('password.sharePassword')}
                          placeholder={i18n.t('hk.passwordPlaceholder')}
                          value={password}
                          onInput={(event) =>
                            setPassword(
                              (event.target as HTMLInputElement).value,
                            )
                          }
                        />
                      </div>
                      <span class="hk-muted">{i18n.t('hk.passwordHint')}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    class="hk-btn hk-btn-primary hk-btn-lg hk-btn-block"
                    disabled={!canSend}
                    onClick={handleShare}
                  >
                    {sendingLabel}
                  </button>
                  {typeof sending === 'number' && (
                    <div class="hk-progress" aria-hidden="true">
                      <div class="hk-progress-track">
                        <div
                          class="hk-progress-bar"
                          style={{ width: `${sending}%` }}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {sent && (
                <div class="hk-card">
                  <div class="hk-card-head">
                    <span class="hk-success-dot">
                      <CheckIcon />
                    </span>
                    <span style={{ flex: 1 }}>{i18n.t('hk.created')}</span>
                    <span class="hk-muted">{deletesText(sent.due_date)}</span>
                  </div>
                  <div class="hk-result">
                    <div class="hk-result-main">
                      <div
                        class="hk-code-grid"
                        role="group"
                        aria-label={`${i18n.t('hk.codeLabel')} ${sent.code}`}
                      >
                        {sent.code.split('').map((digit, index) => (
                          <div
                            class="hk-code-box is-static"
                            key={index}
                            aria-hidden="true"
                          >
                            {digit}
                          </div>
                        ))}
                      </div>
                      <div class="hk-btn-pair">
                        <button
                          type="button"
                          class="hk-btn hk-btn-primary hk-btn-md"
                          onClick={() => handleCopy('link', sentUrl)}
                        >
                          {copied === 'link'
                            ? i18n.t('hk.copied')
                            : i18n.t('hk.copyLink')}
                        </button>
                        <button
                          type="button"
                          class="hk-btn hk-btn-outline hk-btn-md"
                          onClick={() => handleCopy('code', sent.code)}
                        >
                          {copied === 'code'
                            ? i18n.t('hk.copied')
                            : i18n.t('hk.copyCode')}
                        </button>
                      </div>
                    </div>
                    <div
                      class="hk-qr"
                      role="img"
                      aria-label={i18n.t('hk.scanToReceive')}
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  </div>
                  {(sent.isEphemeral || sent.is_encrypted) && (
                    <div class="hk-tags">
                      {sent.isEphemeral && (
                        <span class="hk-tag hk-tag-burn">
                          {i18n.t('home.burnAfterRead')}
                        </span>
                      )}
                      {sent.is_encrypted && (
                        <span class="hk-tag hk-tag-lock">
                          {i18n.t('hk.encrypted')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ---------- receive ---------- */}
          {tab === 'receive' && (
            <section
              id="hk-panel-receive"
              role="tabpanel"
              aria-labelledby="hk-tab-receive"
              class="hk-section"
            >
              <div class="hk-section-head">
                <span class="hk-muted">
                  {share
                    ? `${i18n.t('hk.codeLabel')} ${share.code}`
                    : i18n.t('hk.receiveHint')}
                </span>
                {share && (
                  <button
                    type="button"
                    class="hk-btn hk-btn-ghost"
                    onClick={leaveShare}
                  >
                    {i18n.t('hk.changeCode')}
                  </button>
                )}
              </div>

              {!share && (
                <div class={`hk-code${resolving ? ' is-busy' : ''}`}>
                  <div class="hk-code-grid" aria-hidden="true">
                    {Array.from({ length: CODE_LENGTH }, (_, index) => {
                      const active =
                        codeFocus &&
                        index === activeIndex &&
                        digits.length < CODE_LENGTH
                      return (
                        <div
                          key={index}
                          class={`hk-code-box${digits[index] ? ' is-filled' : ''}${active ? ' is-active' : ''}`}
                        >
                          {digits[index] ?? ''}
                          {active && <span class="hk-caret" />}
                        </div>
                      )
                    })}
                  </div>
                  <input
                    ref={codeInputRef}
                    class="hk-code-input"
                    aria-label={i18n.t('hk.codeLabel')}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    disabled={resolving}
                    onInput={handleCodeInput}
                    onFocus={() => setCodeFocus(true)}
                    onBlur={() => setCodeFocus(false)}
                  />
                </div>
              )}

              {share && (
                <div class="hk-card">
                  {isTextShare && textContent !== null && (
                    <>
                      <div class="hk-text-content">{textContent}</div>
                      <button
                        type="button"
                        class="hk-btn hk-btn-primary hk-btn-md hk-btn-block"
                        onClick={() => handleCopy('text', textContent)}
                      >
                        {copied === 'text'
                          ? i18n.t('hk.copied')
                          : i18n.t('hk.copyText')}
                      </button>
                    </>
                  )}

                  {!isTextShare && (
                    <div class="hk-file-row is-plain">
                      <span class="hk-type-icon">
                        <FileIcon />
                      </span>
                      <span class="hk-file-meta">
                        <span class="hk-ellipsis">{displayName}</span>
                        <span class="hk-muted">
                          {[formatSize(share.size), deletesText(share.due_date)]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </div>
                  )}

                  {locked && (
                    <div class="hk-row-8">
                      <div class="hk-input-wrap">
                        <LockIcon />
                        <input
                          class="hk-input"
                          type="password"
                          name="share-password"
                          autoComplete="off"
                          data-lpignore="true"
                          data-bwignore="true"
                          aria-label={i18n.t('password.sharePassword')}
                          placeholder={i18n.t('hk.lockedPlaceholder')}
                          value={recvPassword}
                          disabled={unlocking}
                          onInput={(event) =>
                            setRecvPassword(
                              (event.target as HTMLInputElement).value,
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') handleUnlock()
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        class="hk-btn hk-btn-primary hk-btn-md"
                        disabled={!recvPassword || unlocking}
                        onClick={handleUnlock}
                      >
                        {isTextShare
                          ? i18n.t('hk.unlockOnly')
                          : i18n.t('hk.unlock')}
                      </button>
                    </div>
                  )}

                  {!isTextShare && !share.is_encrypted && (
                    <a
                      class="hk-btn hk-btn-primary hk-btn-md hk-btn-block"
                      href={`/files/${share.id}?token=${share.token}`}
                      target="_blank"
                      rel="noopener"
                      onClick={() => setDownloaded(true)}
                    >
                      {i18n.t('hk.download')}
                    </a>
                  )}

                  {!isTextShare &&
                    share.is_encrypted &&
                    downloaded &&
                    downloadProgress === null && (
                      <button
                        type="button"
                        class="hk-btn hk-btn-outline hk-btn-md hk-btn-block"
                        onClick={downloadEncryptedFile}
                      >
                        {i18n.t('hk.download')}
                      </button>
                    )}

                  {downloadProgress !== null && (
                    <div class="hk-progress">
                      <div
                        class="hk-progress-track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={downloadProgress}
                      >
                        <div
                          class="hk-progress-bar"
                          style={{ width: `${downloadProgress}%` }}
                        />
                      </div>
                      <span class="hk-muted hk-progress-text">
                        {downloadProgress}%
                      </span>
                    </div>
                  )}

                  {!isTextShare && downloaded && downloadProgress === null && (
                    <div class="hk-card-head">
                      <span class="hk-success-dot">
                        <CheckIcon />
                      </span>
                      <span>{i18n.t('hk.downloaded')}</span>
                    </div>
                  )}

                  {share.is_ephemeral && (
                    <div class="hk-notice hk-muted">
                      <WarnIcon />
                      {i18n.t('hk.burnNotice')}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {historyOpen && (
        <HistoryDrawer
          onClose={() => setHistoryOpen(false)}
          onOpenCode={openCodeFromHistory}
        />
      )}

      {toast && (
        <div
          class={`hk-toast is-${toast.type}`}
          role="status"
          aria-live="polite"
        >
          {toast.type === 'error' ? <WarnIcon /> : <CheckIcon />}
          {toast.text}
        </div>
      )}
    </div>
  )
})

export function Home() {
  return <HomeMain />
}
