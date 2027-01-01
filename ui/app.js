'use strict'

const byId = (id) => document.getElementById(id)
const pages = ['workspace', 'adapters', 'protocols']
const statusLabels = {
  queued: 'Sırada',
  running: 'Çalışıyor',
  done: 'Tamamlandı',
  failed: 'Başarısız',
  cancelled: 'İptal edildi',
}
const dateFormatter = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium',
  timeStyle: 'short',
})
const numberFormatter = new Intl.NumberFormat('tr-TR', {
  maximumFractionDigits: 1,
})
const pendingJobs = new Set()
const fingerprints = new Map()
let state = null
let refreshRequest = null
let detailVersion = 0
let recordingDraft = null

function node(tag, className, text) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

function icon(name) {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  const use = document.createElementNS(namespace, 'use')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('aria-hidden', 'true')
  use.setAttribute('href', '#icon-' + name)
  svg.append(use)
  return svg
}

function button(label, iconName, className, handler) {
  const element = node('button', className)
  element.type = 'button'
  if (iconName) element.append(icon(iconName))
  element.append(document.createTextNode(label))
  element.addEventListener('click', handler)
  return element
}

function localUrl(value) {
  try {
    const url = new URL(value, location.href)
    return url.origin === location.origin &&
      ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : ''
  } catch {
    return ''
  }
}

function download(label, url) {
  const link = node('a', 'button secondary')
  link.href = url
  link.download = ''
  link.append(icon('download'), document.createTextNode(label))
  return link
}

function assetType(mime = '', name = '') {
  const m = String(mime || '').toLowerCase()
  const ext = String(name || '').toLowerCase().split('.').pop()
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext))
    return ['photo', 'Görsel']
  if (m.startsWith('video/') || ['mp4', 'mov', 'mkv', 'm4v'].includes(ext))
    return ['video', 'Video']
  if (m.startsWith('audio/') || ['wav', 'mp3', 'ogg', 'm4a', 'flac', 'aac', 'webm'].includes(ext))
    return ['audio', 'Ses']
  return ['file', 'Dosya']
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return ''
  if (bytes < 1024) return numberFormatter.format(bytes) + ' B'
  if (bytes < 1024 ** 2) return numberFormatter.format(bytes / 1024) + ' KB'
  if (bytes < 1024 ** 3)
    return numberFormatter.format(bytes / 1024 ** 2) + ' MB'
  return numberFormatter.format(bytes / 1024 ** 3) + ' GB'
}

function assetMeta(asset) {
  return [assetType(asset.mime, asset.name)[1], formatSize(asset.size)]
    .filter(Boolean)
    .join(' · ')
}

async function jsonRequest(path, options) {
  const response = await fetch(path, options)
  const payload = await response.json().catch(() => null)
  if (!response.ok)
    throw new Error(
      payload?.error ||
        'Sunucu isteği tamamlayamadı (' + response.status + ').',
    )
  if (!payload) throw new Error('Sunucudan geçerli bir yanıt alınamadı.')
  return payload
}

function describe(error) {
  return error instanceof TypeError
    ? 'Motor bağlantısını kontrol edip tekrar dene.'
    : error.message
}

function setConnection(status, label) {
  const connection = byId('connection')
  if (connection.dataset.state === status) return
  connection.dataset.state = status
  byId('connection-text').textContent = label
}

function updateSection(id, value, render) {
  const fingerprint = JSON.stringify(value)
  if (fingerprints.get(id) === fingerprint) return
  const section = byId(id)
  const focused = section.contains(document.activeElement)
    ? document.activeElement
    : null
  const key = focused?.dataset.focusKey
  const fallback = focused?.closest('[data-focus-row]')?.dataset.focusRow
  render(section)
  fingerprints.set(id, fingerprint)
  if (key) {
    const match = [...section.querySelectorAll('[data-focus-key]')].find(
      (element) => element.dataset.focusKey === key,
    )
    const row = [...section.querySelectorAll('[data-focus-row]')].find(
      (element) => element.dataset.focusRow === fallback,
    )
    ;(match || row)?.focus({ preventScroll: true })
  }
}

function statusLabel(status, label) {
  const element = node('span', 'status-label', label)
  element.dataset.status = status
  return element
}

function showPage(page) {
  for (const name of pages) {
    const active = name === page
    byId(name).hidden = !active
    const control = byId('navigation').querySelector(
      '[data-page="' + name + '"]',
    )
    if (active) control.setAttribute('aria-current', 'page')
    else control.removeAttribute('aria-current')
  }
  document.title = byId(page + '-title').textContent + ' · Media Engine'
}

function openDetail(title) {
  const dialog = byId('detail-dialog')
  byId('detail-title').textContent = title
  byId('detail-body').replaceChildren()
  byId('detail-footer').replaceChildren()
  byId('detail-footer').hidden = true
  if (!dialog.open) dialog.showModal()
  return ++detailVersion
}

function previewAsset(asset) {
  openDetail(
    asset.name +
      (asset.metadata?.adapter ? ' · ' + asset.metadata.adapter : ''),
  )
  const body = byId('detail-body')
  const [type] = assetType(asset.mime, asset.name)
  const url = localUrl(asset.url)
  if (!url) {
    body.append(node('p', 'feedback', 'Bu dosyanın bağlantısı kullanılamıyor.'))
    return
  }

  let media
  if (type === 'photo') {
    media = node('img')
    media.alt = asset.name
    media.src = url
    media.addEventListener(
      'error',
      () => {
        media.replaceWith(
          node(
            'p',
            'feedback',
            'Görsel açılamadı. Dosyayı indirerek açabilirsin.',
          ),
        )
      },
      { once: true },
    )
    body.append(media)
  } else if (type === 'video') {
    media = node('video')
    media.controls = true
    media.autoplay = true
    media.playsInline = true
    media.preload = 'auto'
    media.setAttribute('aria-label', asset.name)
    media.addEventListener(
      'error',
      () => {
        media.replaceWith(
          node(
            'p',
            'feedback',
            'Video oynatılamadı. Dosyayı indirerek açabilirsin.',
          ),
        )
      },
      { once: true },
    )
    media.src = url
    body.append(media)
    media.play().catch(() => {})
  } else if (type === 'audio') {
    const card = node('div', 'audio-player-card')
    const info = node('div', 'audio-player-info')
    info.append(
      icon('audio'),
      node('div', '', ''),
    )
    info.lastChild.append(
      node('strong', '', asset.name),
      node('p', 'asset-meta', assetMeta(asset)),
    )
    media = node('audio')
    media.controls = true
    media.autoplay = true
    media.preload = 'auto'
    media.setAttribute('aria-label', asset.name)
    media.addEventListener(
      'error',
      () => {
        media.replaceWith(
          node(
            'p',
            'feedback',
            'Ses oynatılamadı. Dosyayı indirerek açabilirsin.',
          ),
        )
      },
      { once: true },
    )
    media.src = url
    card.append(info, media)
    body.append(card)
    media.play().catch(() => {})
  } else {
    body.append(
      node('p', 'feedback', 'Bu dosyayı indirdikten sonra açabilirsin.'),
    )
  }

  const footer = byId('detail-footer')
  footer.append(download('Dosyayı indir', url))
  footer.hidden = false
}

async function showProtocol(id) {
  const version = openDetail(id)
  const body = byId('detail-body')
  body.append(node('p', 'feedback', 'Protokol yükleniyor…'))
  try {
    const protocol = await jsonRequest(
      '/api/protocols/' + encodeURIComponent(id),
    )
    if (detailVersion === version)
      body.replaceChildren(node('pre', '', protocol.text))
  } catch (error) {
    if (detailVersion === version)
      body.replaceChildren(
        node('p', 'job-error', 'Protokol açılamadı. ' + describe(error)),
      )
  }
}

let shown = 12
byId('more').addEventListener('click', () => {
  shown += 24
  renderState(state)
})
function renderGallery(assets) {
  byId('more').hidden = assets.length <= shown
  byId('gallery-count').textContent = assets.length + ' dosya'
  byId('gallery-empty').hidden = assets.length > 0
  byId('gallery-assets').hidden = assets.length === 0
  byId('gallery-message').textContent = 'Henüz çıktı yok'
  byId('gallery-hint').textContent =
    'Üretilen görseller, videolar ve sesler burada görünür.'

  assets = assets.slice(0, shown)
  updateSection('gallery-assets', assets, (section) => {
    section.replaceChildren(
      ...assets.map((asset) => {
        const card = button('', '', 'asset-card', () => previewAsset(asset))
        card.dataset.focusKey = asset.jobId + '/' + asset.id
        const thumbnail = node('span', 'asset-image')
        const [type] = assetType(asset.mime, asset.name)
        const url = localUrl(asset.url)
        if (type === 'photo' && url) {
          const image = node('img')
          image.alt = ''
          image.loading = 'lazy'
          image.decoding = 'async'
          image.addEventListener('error', () => image.replaceWith(icon(type)), {
            once: true,
          })
          image.src = url
          thumbnail.append(image)
        } else if (type === 'video' && url) {
          const vid = node('video')
          vid.muted = true
          vid.playsInline = true
          vid.preload = 'metadata'
          vid.src = url + '#t=0.1'
          vid.addEventListener('error', () => vid.remove(), { once: true })
          const badge = node('span', 'media-badge')
          badge.append(icon('video'))
          thumbnail.append(vid, badge)
        } else if (type === 'audio') {
          const badge = node('span', 'audio-thumb')
          badge.append(icon('audio'), node('span', '', 'Dinle'))
          thumbnail.append(badge)
        } else {
          thumbnail.append(icon(type))
        }
        const copy = node('span', 'asset-card-copy')
        copy.append(
          node(
            'strong',
            '',
            asset.name === 'frame.png'
              ? asset.step + ' · ' + asset.name
              : asset.name,
          ),
          node('span', 'asset-meta', assetMeta(asset)),
        )
        card.append(thumbnail, copy)
        return card
      }),
    )
  })
}

function renderInputs(inputs) {
  byId('input-count').textContent = inputs.length + ' dosya'
  updateSection('inputs', inputs, (section) => {
    if (!inputs.length) {
      section.replaceChildren(node('p', 'empty-row', 'Henüz dosya eklenmedi.'))
      return
    }
    section.replaceChildren(
      ...inputs.map((asset) => {
        const row = button('', assetType(asset.mime, asset.name)[0], 'file-row', () =>
          previewAsset(asset),
        )
        row.dataset.focusKey = asset.id
        const copy = node('span', 'file-copy')
        copy.append(
          node('span', 'file-name', asset.name),
          node('span', 'asset-meta', assetMeta(asset)),
        )
        row.append(copy, icon('arrow'))
        return row
      }),
    )
  })
}

function jobAction(job, action, label, iconName) {
  const control = button(label, iconName, 'button secondary', () =>
    updateJob(job, action),
  )
  control.dataset.focusKey = job.id + '/' + action
  if (pendingJobs.has(job.id)) control.setAttribute('aria-disabled', 'true')
  control.setAttribute('aria-label', label + ' · ' + (job.title || job.id))
  return control
}

function renderJobs(jobs) {
  byId('jobs-count').textContent = jobs.length + ' iş'
  updateSection('jobs', [jobs, [...pendingJobs]], (section) => {
    if (!jobs.length) {
      section.replaceChildren(node('p', 'empty-row', 'Henüz iş yok.'))
      return
    }
    section.replaceChildren(
      ...jobs.map((job) => {
        const row = node('article', 'job-row')
        row.tabIndex = -1
        row.dataset.focusKey = job.id
        row.dataset.focusRow = job.id
        const copy = node('div', 'job-copy')
        const title = job.title || job.id
        copy.append(node('strong', 'job-title', title))
        const created = new Date(job.created)
        if (job.created && !Number.isNaN(created.getTime())) {
          const date = node('time', 'asset-meta', dateFormatter.format(created))
          date.dateTime = job.created
          copy.append(date)
        }
        if (job.error) copy.append(node('p', 'job-error', job.error))
        row.append(
          copy,
          statusLabel(job.status, statusLabels[job.status] || job.status),
        )
        const actions = node('div', 'job-actions')
        if (job.status === 'queued' || job.status === 'running') {
          actions.append(jobAction(job, 'cancel', 'İptal et', 'x'))
        }
        if (job.status === 'failed' || job.status === 'cancelled') {
          actions.append(jobAction(job, 'retry', 'Yeniden dene', 'retry'))
        }
        if (job.assets?.length && job.status === 'done') {
          const zip = download(
            'ZIP indir',
            '/api/jobs/' + encodeURIComponent(job.id) + '/zip',
          )
          zip.dataset.focusKey = job.id + '/zip'
          zip.setAttribute('aria-label', 'ZIP indir · ' + title)
          actions.append(zip)
        }
        if (actions.childElementCount) row.append(actions)
        return row
      }),
    )
  })
}

function renderAdapters(adapters) {
  updateSection('adapter-list', adapters, (section) => {
    if (!adapters.length) {
      section.replaceChildren(node('p', 'empty-row', 'Kayıtlı adaptör yok.'))
      return
    }
    section.replaceChildren(
      ...adapters.map((adapter) => {
        const row = node('article', 'catalog-row')
        const copy = node('div', 'catalog-copy')
        copy.append(node('h2', '', adapter.id))
        if (adapter.operations?.length)
          copy.append(node('p', '', adapter.operations.join(' · ')))
        if (!adapter.available && adapter.reason)
          copy.append(node('p', '', adapter.reason))
        row.append(
          icon('tool'),
          copy,
          statusLabel(
            adapter.available ? 'done' : 'unavailable',
            adapter.available ? 'Kullanılabilir' : 'Kullanılamıyor',
          ),
        )
        return row
      }),
    )
  })
}

function renderProtocols(protocols) {
  updateSection('protocol-list', protocols, (section) => {
    if (!protocols.length) {
      section.replaceChildren(node('p', 'empty-row', 'Kayıtlı protokol yok.'))
      return
    }
    section.replaceChildren(
      ...protocols.map((protocol) => {
        const row = node('div', 'catalog-row protocol-row')
        const control = button('', 'book', 'protocol-button', () =>
          showProtocol(protocol.id),
        )
        control.dataset.focusKey = protocol.id
        control.append(node('strong', '', protocol.id), icon('arrow'))
        row.append(control)
        return row
      }),
    )
  })
}

function renderState(current) {
  renderGallery(
    current.jobs.flatMap((job) =>
      (job.assets || []).map((asset) => ({ ...asset, jobId: job.id })),
    ),
  )
  renderJobs(current.jobs)
  renderInputs(current.inputs)
  renderAdapters(current.adapters)
  renderProtocols(current.protocols)
}

function announce(message) {
  byId('announcement').textContent = message
}

function showOffline() {
  if (state) return
  byId('gallery-message').textContent = 'Motora bağlanılamadı'
  byId('gallery-hint').textContent = 'Bağlantı yeniden deneniyor.'
  for (const id of ['jobs', 'inputs', 'adapter-list', 'protocol-list']) {
    byId(id).replaceChildren(
      node('p', 'empty-row', 'Motor bağlantısı bekleniyor.'),
    )
  }
}

function refreshState() {
  if (refreshRequest) return refreshRequest
  refreshRequest = jsonRequest('/api/state', { cache: 'no-store' })
    .then((current) => {
      renderState(current)
      state = current
      setConnection('online', 'Motor hazır')
    })
    .catch(() => {
      setConnection('offline', 'Bağlantı yok')
      showOffline()
    })
    .finally(() => {
      refreshRequest = null
    })
  return refreshRequest
}

async function refreshAfterChange() {
  if (refreshRequest) await refreshRequest
  await refreshState()
}

async function updateJob(job, action) {
  if (pendingJobs.has(job.id)) return
  pendingJobs.add(job.id)
  if (state) renderJobs(state.jobs)

  try {
    await jsonRequest(
      '/api/jobs/' + encodeURIComponent(job.id) + '/' + action,
      { method: 'POST' },
    )
    announce(
      action === 'cancel'
        ? 'İptal isteği gönderildi.'
        : 'Yeniden deneme isteği gönderildi.',
    )
    await refreshAfterChange()
  } catch (error) {
    openDetail(
      action === 'cancel' ? 'İş iptal edilemedi' : 'İş yeniden başlatılamadı',
    )
    byId('detail-body').append(node('p', 'job-error', describe(error)))
  } finally {
    pendingJobs.delete(job.id)
    if (state) renderJobs(state.jobs)
  }
}

function upload(blob, name) {
  return jsonRequest('/api/upload?name=' + encodeURIComponent(name), {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
}

function inputStatus(message, tone = '') {
  const feedback = byId('input-status')
  feedback.dataset.tone = tone
  feedback.textContent = message
}

async function uploadFiles(files) {
  const fileButton = byId('file-button')
  if (fileButton.getAttribute('aria-disabled') === 'true') return
  fileButton.setAttribute('aria-disabled', 'true')
  const failures = []
  for (const [index, file] of files.entries()) {
    inputStatus(
      'Yükleniyor (' + (index + 1) + '/' + files.length + ') · ' + file.name,
    )
    try {
      await upload(file, file.name)
    } catch (error) {
      failures.push(file.name + ' · ' + describe(error))
    }
  }
  await refreshAfterChange()
  if (failures.length)
    inputStatus('Yüklenemedi: ' + failures.join(' / '), 'error')
  else
    inputStatus(
      files.length === 1 ? 'Dosya eklendi.' : files.length + ' dosya eklendi.',
    )
  fileButton.removeAttribute('aria-disabled')
}

function microphoneError(error) {
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError')
    return 'Tarayıcı mikrofon izni vermedi. İzinleri kontrol edip tekrar dene.'
  if (error.name === 'NotFoundError')
    return 'Mikrofon bulunamadı. Bir mikrofon bağlayıp tekrar dene.'
  return 'Ses kaydı başlatılamadı. Mikrofonu kontrol edip tekrar dene.'
}

function closeRecordingDraft() {
  const player = byId('record-audio')
  player.pause()
  player.removeAttribute('src')
  player.load()
  if (recordingDraft) URL.revokeObjectURL(recordingDraft.url)
  recordingDraft = null
  byId('record-preview').hidden = true
  byId('record-button').hidden = false
  if (!byId('workspace').hidden) byId('record-button').focus()
}

function showRecordingDraft(blob) {
  recordingDraft = { blob, url: URL.createObjectURL(blob) }
  byId('record-audio').src = recordingDraft.url
  byId('record-preview').hidden = false
  if (!byId('workspace').hidden) byId('save-record').focus()
}

async function startRecording() {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder !== 'function'
  ) {
    inputStatus(
      'Bu tarayıcıda ses kaydı kullanılamıyor. Bir ses dosyası yükleyebilirsin.',
      'error',
    )
    return
  }

  const recordButton = byId('record-button')
  if (recordButton.getAttribute('aria-disabled') === 'true') return
  const stopButton = byId('stop-button')
  const indicator = byId('recording')
  const time = byId('record-time')
  recordButton.setAttribute('aria-disabled', 'true')
  inputStatus('Mikrofon izni bekleniyor…')
  let stream
  let timer
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const recorder = new MediaRecorder(stream)
    const parts = []
    let recordingError = false
    recorder.addEventListener('dataavailable', ({ data }) => {
      if (data.size) parts.push(data)
    })
    recorder.addEventListener('error', () => {
      recordingError = true
    })
    recorder.addEventListener('stop', () => {
      clearInterval(timer)
      stream.getTracks().forEach((track) => track.stop())
      stopButton.onclick = null
      stopButton.removeAttribute('aria-disabled')
      indicator.hidden = true
      const blob = new Blob(parts, {
        type: recorder.mimeType || parts[0]?.type || '',
      })
      if (blob.size && !recordingError) {
        showRecordingDraft(blob)
        inputStatus('Kayıt hazır.')
      } else {
        recordButton.hidden = false
        if (!byId('workspace').hidden) recordButton.focus()
        inputStatus('Ses kaydedilemedi. Tekrar dene.', 'error')
      }
    })
    recorder.start()
    const started = performance.now()
    time.textContent = '00:00'
    timer = setInterval(() => {
      const elapsed = Math.floor((performance.now() - started) / 1000)
      time.textContent =
        String(Math.floor(elapsed / 60)).padStart(2, '0') +
        ':' +
        String(elapsed % 60).padStart(2, '0')
    }, 250)
    recordButton.hidden = true
    indicator.hidden = false
    stopButton.removeAttribute('aria-disabled')
    if (!byId('workspace').hidden) stopButton.focus()
    stopButton.onclick = () => {
      if (stopButton.getAttribute('aria-disabled') === 'true') return
      if (recorder.state === 'recording') {
        stopButton.setAttribute('aria-disabled', 'true')
        recorder.stop()
      }
    }
    inputStatus('Ses kaydı başladı.')
  } catch (error) {
    clearInterval(timer)
    stream?.getTracks().forEach((track) => track.stop())
    inputStatus(microphoneError(error), 'error')
  } finally {
    recordButton.removeAttribute('aria-disabled')
  }
}

async function saveRecording() {
  if (!recordingDraft) return
  const save = byId('save-record')
  const discard = byId('discard-record')
  if (save.getAttribute('aria-disabled') === 'true') return
  const blob = recordingDraft.blob
  const mime = (blob.type || '').split(';')[0].trim().toLowerCase()
  const extensions = new Map([
    ['audio/mp4', 'm4a'],
    ['audio/ogg', 'ogg'],
    ['audio/webm', 'webm'],
    ['audio/wav', 'wav'],
    ['audio/mpeg', 'mp3'],
    ['audio/flac', 'flac'],
  ])
  const extension = extensions.get(mime) || 'webm'
  const name =
    'ses-kaydi-' +
    new Date().toISOString().replace(/[:.]/g, '-') +
    '.' +
    extension
  save.setAttribute('aria-disabled', 'true')
  discard.setAttribute('aria-disabled', 'true')
  inputStatus('Kayıt yükleniyor…')
  try {
    await upload(blob, name)
    closeRecordingDraft()
    await refreshAfterChange()
    inputStatus('Ses kaydı girdilere eklendi.')
  } catch (error) {
    inputStatus('Kayıt yüklenemedi. ' + describe(error), 'error')
  } finally {
    save.removeAttribute('aria-disabled')
    discard.removeAttribute('aria-disabled')
  }
}

byId('navigation').addEventListener('click', (event) => {
  const control = event.target.closest('[data-page]')
  if (control) showPage(control.dataset.page)
})

const detailDialog = byId('detail-dialog')
detailDialog.addEventListener('close', () => {
  detailVersion++
  byId('detail-body')
    .querySelectorAll('audio, video')
    .forEach((m) => {
      m.pause()
      m.removeAttribute('src')
      m.load()
    })
  byId('detail-body').replaceChildren()
})
detailDialog.addEventListener('click', (event) => {
  if (event.target !== detailDialog || (!event.clientX && !event.clientY)) return
  const rect = detailDialog.getBoundingClientRect()
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  if (!inside) detailDialog.close()
})

let pollTimer
byId('shutdown-button').addEventListener('click', async () => {
  const btn = byId('shutdown-button')
  if (btn.getAttribute('aria-disabled') === 'true') return
  btn.setAttribute('aria-disabled', 'true')
  try {
    clearInterval(pollTimer)
    await jsonRequest('/api/shutdown', { method: 'POST' })
    setConnection('offline', 'Kapatıldı')
    openDetail('Media Engine kapatıldı')
    byId('detail-body').append(
      node('p', 'feedback', 'Motor güvenli şekilde kapatıldı. Bu sekmeyi kapatabilirsiniz.'),
    )
    window.close()
  } catch (error) {
    btn.removeAttribute('aria-disabled')
    inputStatus('Kapatılamadı: ' + describe(error), 'error')
  }
})

byId('file-button').addEventListener('click', () => {
  if (byId('file-button').getAttribute('aria-disabled') === 'true') return
  byId('file-input').click()
})
byId('file-input').addEventListener('change', (event) => {
  const files = Array.from(event.target.files)
  event.target.value = ''
  if (files.length) void uploadFiles(files)
})

byId('record-button').addEventListener('click', startRecording)
byId('save-record').addEventListener('click', saveRecording)
byId('discard-record').addEventListener('click', () => {
  if (byId('discard-record').getAttribute('aria-disabled') === 'true') return
  closeRecordingDraft()
  inputStatus('Kayıt silindi.')
})

void refreshState()
pollTimer = setInterval(refreshState, 2500)
