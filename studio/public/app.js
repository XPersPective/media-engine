const byId = (id) => document.getElementById(id)
const sessionKey = 'media-engine-studio-token'
const maxUpload = 5 * 1024 * 1024
const apiProviders = new Set(['openai', 'claude', 'openrouter'])
const speechSupport = window.SpeechRecognition || window.webkitSpeechRecognition
const drafts = new Map()
const configs = new Map()
const projectChoices = new Map()
function rememberChoice() {
  if (!activeProject) return
  projectChoices.set(activeProject, {
    provider: byId('provider').value,
    group: byId('group').value,
    freeOnly: byId('free-only').checked,
  })
}
function restoreChoice(id) {
  const choice = projectChoices.get(id)
  byId('provider').value = choice?.provider || 'pool'
  byId('group').value =
    choice?.group ||
    (state.groups.find((g) => g.id === 'free') || state.groups[0])?.id ||
    ''
  byId('free-only').checked = choice?.freeOnly ?? true
  renderSettings()
}
const assetViews = new Map()
let token = getToken()
let state = { projects: [], providers: [], groups: [] }
let activeProject
let currentDetails
let historySignature
let pollTimer
let connectionId = 0
let projectReadId = 0
let microphone
let recorded

function getToken() {
  const fragment = new URLSearchParams(location.hash.slice(1))
  if (fragment.has('token')) {
    const incoming = fragment.get('token') || ''
    history.replaceState(null, '', location.pathname + location.search)
    saveToken(incoming)
    return incoming
  }
  try {
    return sessionStorage.getItem(sessionKey) || ''
  } catch {
    return ''
  }
}

function saveToken(value) {
  try {
    if (value) sessionStorage.setItem(sessionKey, value)
    else sessionStorage.removeItem(sessionKey)
  } catch {
    // Work with the in-memory token if this browser blocks session storage.
  }
}

function node(tag, className, content) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (content != null) element.textContent = content
  return element
}

function button(text, style = 'secondary') {
  const element = node('button', 'button ' + style, text)
  element.type = 'button'
  return element
}

function notice(text = '') {
  const el = byId('notice')
  el.textContent = text
  el.hidden = !text
  if (text) el.scrollIntoView({ block: 'nearest' })
}

function friendlyError(error) {
  return error instanceof TypeError
    ? 'Stüdyoya bağlanılamadı. Yerel sunucunun açık olduğunu kontrol et.'
    : error.message
}

async function request(path, options = {}) {
  const requestSession = connectionId
  const response = await fetch(path, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, ...options.headers },
    cache: 'no-store',
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (response.status === 401 && connectionId === requestSession) {
      connectionId += 1
      token = ''
      saveToken('')
      selectProject()
      configs.clear()
      projectChoices.clear()
      byId('api-key').value = ''
      if (byId('project-dialog').open) byId('project-dialog').close()
      showScreen('login')
      byId('projects').replaceChildren()
      byId('new-project').disabled = true
      notice(
        'Oturum anahtarı geçersiz. Terminaldeki özel bağlantıyı yeniden aç.',
      )
    }
    const error = new Error(
      response.status === 401
        ? 'Oturum anahtarı geçersiz. Terminaldeki özel bağlantıyı yeniden aç.'
        : data.error || 'İstek tamamlanamadı. HTTP ' + response.status,
    )
    error.status = response.status
    throw error
  }
  return response
}

async function json(path, body) {
  return (
    await request(
      path,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    )
  ).json()
}

function pathFor(projectId) {
  return '/api/projects/' + encodeURIComponent(projectId)
}

function showScreen(id) {
  for (const screen of ['login', 'welcome', 'studio'])
    byId(screen).hidden = screen !== id
  byId('model-settings').hidden = id !== 'studio'
  byId('shutdown-button').hidden = id === 'login'
}

function mobileProjects(open) {
  byId('project-toggle').setAttribute('aria-expanded', String(open))
  byId('project-panel').classList.toggle('is-open', open)
}

function renderProjects() {
  byId('projects').replaceChildren(
    ...state.projects.map((project) => {
      const row = node('li')
      const link = button(project.name, 'quiet project-link')
      if (project.id === activeProject)
        link.setAttribute('aria-current', 'page')
      link.addEventListener('click', () => {
        mobileProjects(false)
        if (project.id !== activeProject) {
          notice()
          selectProject(project.id)
        }
        byId('main').focus({ preventScroll: true })
      })
      row.append(link)
      return row
    }),
  )
}

async function connect() {
  const attempt = ++connectionId
  notice()
  try {
    if (!token) {
      showScreen('login')
      return
    }
    state = await json('/api/state')
    if (attempt !== connectionId) return
    initializeSettings()
    byId('new-project').disabled = false
    selectProject(activeProject || state.projects[0]?.id)
  } catch (error) {
    if (attempt === connectionId) {
      showScreen('login')
      notice(friendlyError(error))
    }
  }
}

function clearPreviewCache() {
  for (const view of assetViews.values()) {
    if (view.url) URL.revokeObjectURL(view.url)
  }
  assetViews.clear()
}

function selectProject(id) {
  clearTimeout(pollTimer)
  projectReadId += 1
  cancelMicrophone()
  byId('model-settings').open = false
  clearPreviewCache()
  rememberChoice()
  activeProject = id
  restoreChoice(id)
  currentDetails = undefined
  historySignature = undefined
  const name = state.projects.find((project) => project.id === id)?.name
  byId('current-project').textContent = name || 'Çalışma alanı'
  renderProjects()
  showScreen(id ? 'studio' : 'welcome')
  if (!id) return
  if (!drafts.has(id))
    drafts.set(id, {
      text: '',
      files: [],
      status: '',
      sending: false,
      pending: null,
    })
  byId('prompt').value = drafts.get(id).text
  autoSizePrompt()
  byId('messages').replaceChildren()
  byId('jobs').replaceChildren()
  byId('history').hidden = !drafts.get(id).pending
  byId('intro').hidden = true
  updateComposer()
  void refreshProject(id)
}

function queuePoll(id) {
  clearTimeout(pollTimer)
  if (id !== activeProject) return
  if (
    currentDetails?.jobs.some(({ status }) =>
      ['queued', 'running'].includes(status),
    )
  ) {
    pollTimer = setTimeout(() => refreshProject(id, true), 2000)
  }
}

async function refreshProject(id, polling = false) {
  const readId = ++projectReadId
  try {
    const details = await json(pathFor(id))
    if (id !== activeProject || readId !== projectReadId) return
    currentDetails = details
    renderHistory(details)
    queuePoll(id)
  } catch (error) {
    if (id !== activeProject || readId !== projectReadId) return
    notice(friendlyError(error))
    if (polling) queuePoll(id)
  }
}

function renderAssets(items, id) {
  if (!items?.length) return null
  const list = node('ul', 'assets')
  for (const asset of items) {
    list.append(makeAssetView(asset, id))
  }
  return list
}

function closeOnBackdrop(dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog || (!event.clientX && !event.clientY)) return
    const rect = dialog.getBoundingClientRect()
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    if (!inside) dialog.close()
  })
}

function openMediaLightbox(title, type, url) {
  const dialog = byId('media-dialog')
  const body = byId('media-dialog-body')
  byId('media-dialog-title').textContent = title
  body.replaceChildren()
  const el = node(type === 'image' ? 'img' : type)
  if (type === 'image') el.alt = title
  else {
    el.controls = true
    el.autoplay = true
    el.setAttribute('aria-label', title)
  }
  el.src = url
  body.append(el)
  if (!dialog.open) dialog.showModal()
}

function makeAssetView(asset, projectId) {
  const item = node('li', 'asset')
  const mediaType = /^(image|video|audio)\//.exec(asset.mime || '')?.[1]
  const feedback = node('p', 'meta')
  feedback.setAttribute('role', 'status')
  const download = button('İndir', 'quiet compact-btn')
  download.setAttribute('aria-label', asset.name + ' dosyasını indir')
  const actions = node('div', 'asset-actions')
  actions.append(download)
  item.append(
    node('p', 'asset-name', asset.name),
    node('p', 'meta', Intl.NumberFormat('tr-TR').format(asset.size) + ' bayt'),
    feedback,
    actions,
  )
  if (mediaType) {
    void (async () => {
      try {
        const url = await assetUrl(projectId, asset.id)
        if (!item.isConnected) return
        const media = node(mediaType === 'image' ? 'img' : mediaType)
        if (mediaType === 'image') {
          media.alt = asset.name
          media.addEventListener('click', () =>
            openMediaLightbox(asset.name, 'image', url),
          )
        } else {
          media.controls = true
          media.preload = 'metadata'
          media.setAttribute('aria-label', asset.name)
          if (mediaType === 'video') media.playsInline = true
        }
        media.addEventListener(
          'error',
          () => {
            feedback.textContent =
              'Tarayıcı bu dosyayı oynatamadı. Dosyayı indirebilirsin.'
          },
          { once: true },
        )
        media.src = url
        item.prepend(media)
      } catch (error) {
        if (item.isConnected) feedback.textContent = friendlyError(error)
      }
    })()
  }
  download.addEventListener('click', async () => {
    download.disabled = true
    try {
      const url = await assetUrl(projectId, asset.id)
      const link = node('a')
      link.href = url
      link.download = asset.name
      document.body.append(link)
      link.click()
      link.remove()
    } catch (error) {
      feedback.textContent = friendlyError(error)
    } finally {
      download.disabled = false
    }
  })
  return item
}

async function assetUrl(projectId, assetId) {
  const key = projectId + '/' + assetId
  if (assetViews.has(key)) return assetViews.get(key).pending
  const view = {}
  view.pending = (async () => {
    const response = await request(
      pathFor(projectId) + '/assets/' + encodeURIComponent(assetId),
    )
    const blob = await response.blob()
    if (assetViews.get(key) !== view)
      throw new Error('Dosya görünümü kapatıldı.')
    view.url = URL.createObjectURL(blob)
    return view.url
  })().catch((error) => {
    if (assetViews.get(key) === view) assetViews.delete(key)
    throw error
  })
  assetViews.set(key, view)
  return view.pending
}

const statusLabels = {
  queued: 'Sırada',
  running: 'Çalışıyor',
  done: 'Tamamlandı',
  failed: 'Başarısız',
  cancelled: 'İptal edildi',
}

function renderHistory(details, scroll = false) {
  const draft = drafts.get(details.id)
  const pending = draft?.pending || null
  const hasContent =
    details.messages.length > 0 || details.jobs.length > 0 || !!pending
  byId('history').hidden = !hasContent
  byId('intro').hidden = hasContent
  const messageSignature = JSON.stringify([details.messages, pending])
  if (messageSignature !== historySignature?.messages) {
    const messages = details.messages.map((message) => {
      const entry = node(
        'article',
        'message ' + (message.role === 'user' ? 'user' : 'assistant'),
      )
      entry.append(
        node('p', 'message-author', message.role === 'user' ? 'Sen' : 'Stüdyo'),
      )
      if (message.text) entry.append(node('p', 'message-text', message.text))
      const assets = renderAssets(message.attachments, details.id)
      if (assets) entry.append(assets)
      if (message.plan) entry.append(renderPlan(message, details.id))
      return entry
    })
    if (pending) {
      const userEntry = node('article', 'message user')
      userEntry.append(node('p', 'message-author', 'Sen'))
      if (pending.text)
        userEntry.append(node('p', 'message-text', pending.text))
      if (pending.fileNames?.length) {
        const chips = node('p', 'meta', 'Ekler: ' + pending.fileNames.join(', '))
        userEntry.append(chips)
      }
      const waitEntry = node('article', 'message assistant pending')
      waitEntry.append(node('p', 'message-author', 'Stüdyo'))
      const line = node('p', 'thinking-line')
      const dots = node('span', 'thinking-dots')
      dots.setAttribute('aria-hidden', 'true')
      dots.append(node('span'), node('span'), node('span'))
      line.append(dots, node('span', '', pending.phase || 'Yanıt hazırlanıyor…'))
      waitEntry.append(line)
      messages.push(userEntry, waitEntry)
    }
    byId('messages').replaceChildren(...messages)
    if (scroll && messages.length) {
      messages.at(-1).scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }
  const jobsSignature = JSON.stringify(details.jobs)
  if (jobsSignature !== historySignature?.jobs)
    renderJobs(details.jobs, details.id)
  historySignature = { messages: messageSignature, jobs: jobsSignature }
}

function renderPlan(message, projectId) {
  const plan = node('section', 'plan')
  plan.append(node('h3', '', message.plan.title))
  const steps = node('ol')
  for (const step of message.plan.steps) {
    steps.append(node('li', '', step.adapter + ' / ' + step.operation))
  }
  plan.append(steps)
  if (message.plan.steps.some((s) => s.adapter === 'audio-edgetts'))
    plan.append(
      node(
        'p',
        'meta',
        'Onay verdiğinde seslendirilecek metin Edge TTS hizmetine gönderilir.',
      ),
    )
  const detail = node('details', 'plan-data')
  detail.append(
    node('summary', '', 'İşlemlerin ayrıntıları'),
    node('pre', '', JSON.stringify(message.plan.steps, null, 2)),
  )
  plan.append(detail)
  if (message.jobId) {
    plan.append(node('p', 'meta', 'Öneri onaylandı.'))
    return plan
  }
  const approve = button('Onayla ve çalıştır', 'primary')
  const feedback = node('p', 'meta')
  feedback.setAttribute('role', 'status')
  approve.addEventListener('click', async () => {
    approve.disabled = true
    feedback.textContent = 'Başlatılıyor…'
    try {
      await json(pathFor(projectId) + '/approve', { messageId: message.id })
      if (activeProject === projectId) await refreshProject(projectId)
      feedback.textContent = 'Öneri onaylandı.'
    } catch (error) {
      feedback.textContent = friendlyError(error)
      approve.disabled = false
    }
  })
  plan.append(approve, feedback)
  return plan
}

function renderJobs(jobs, projectId) {
  const container = byId('jobs')
  if (!jobs.length) {
    container.replaceChildren()
    return
  }
  let list = container.querySelector(':scope > .job-list')
  if (!list || list.dataset.projectId !== projectId) {
    list = node('section', 'job-list')
    list.dataset.projectId = projectId
    list.append(node('h3', '', 'İşler ve çıktılar'))
    container.replaceChildren(list)
  }
  const existing = new Map(
    [...list.querySelectorAll(':scope > article.job')].map((el) => [
      el.dataset.jobId,
      el,
    ]),
  )
  const nodes = []
  for (const job of jobs) {
    const signature = JSON.stringify(job)
    const prev = existing.get(job.id)
    if (prev && prev.dataset.signature === signature) {
      nodes.push(prev)
      continue
    }
    const entry = node('article', 'job')
    entry.dataset.jobId = job.id
    entry.dataset.signature = signature
    const header = node('div', 'job-header')
    const status = node(
      'span',
      'job-status',
      statusLabels[job.status] || job.status,
    )
    status.dataset.status = job.status
    header.append(node('p', 'job-title', job.title), status)
    entry.append(header)
    if (job.error) entry.append(node('p', 'job-error', job.error))
    const assets = renderAssets(job.assets, projectId)
    if (assets) entry.append(assets)
    nodes.push(entry)
  }
  const heading = list.firstElementChild
  let cursor = heading.nextElementSibling
  for (const entry of nodes) {
    if (cursor === entry) {
      cursor = cursor.nextElementSibling
      continue
    }
    if (cursor && cursor.dataset.jobId === entry.dataset.jobId) {
      const next = cursor.nextElementSibling
      cursor.replaceWith(entry)
      cursor = next
      continue
    }
    list.insertBefore(entry, cursor)
  }
  while (cursor) {
    const next = cursor.nextElementSibling
    cursor.remove()
    cursor = next
  }
}

function initializeSettings() {
  byId('provider').replaceChildren(
    ...state.providers.map(
      (provider) => new Option(provider.label, provider.id),
    ),
  )
  byId('provider').value = state.providers.some(({ id }) => id === 'pool')
    ? 'pool'
    : state.providers[0]?.id || ''
  byId('group').replaceChildren(
    ...state.groups.map(
      (group) => new Option(group.name + ' (' + group.count + ')', group.id),
    ),
  )
  if (state.groups.some(({ id }) => id === 'free')) byId('group').value = 'free'
  renderSettings()
}

function selectedProvider() {
  return state.providers.find(({ id }) => byId('provider').value === id)
}

function currentConfig() {
  const provider = activeProject + '/' + byId('provider').value
  if (!configs.has(provider))
    configs.set(provider, {
      key: '',
      model: selectedProvider()?.models?.[0] || '',
    })
  return configs.get(provider)
}

function renderSettings() {
  const provider = selectedProvider()
  const id = provider?.id
  const config = currentConfig()
  byId('model-label').textContent = provider?.label || 'Model ayarları'
  byId('provider-status').textContent =
    provider?.reason ||
    (provider?.available ? 'Kullanılabilir' : 'Kullanılamıyor')
  byId('pool-settings').hidden = id !== 'pool'
  byId('model-fields').hidden = !id || id === 'pool'
  byId('key-fields').hidden = !apiProviders.has(id)
  byId('model').placeholder =
    id === 'opencode' ? 'sağlayıcı/model' : 'Model adı'
  byId('model').value = config.model
  byId('models').replaceChildren(
    ...(provider?.models || []).map((model) => new Option(model, model)),
  )
  byId('api-key').value = config.key
  byId('attachment-note').textContent = apiProviders.has(id)
    ? 'API sağlayıcısı eklediğin görselleri görebilir. Ses ve video, medya işlemlerinde girdi olarak kullanılır.'
    : 'Komut satırı sağlayıcısı eklerin adını, kimliğini ve teknik bilgilerini alır. Ses ve video, medya işlemlerinde girdi olarak kullanılır.'
}

function updateComposer() {
  const draft = drafts.get(activeProject)
  if (!draft) return
  const attachments = byId('attachments')
  attachments.hidden = !draft.files.length
  attachments.replaceChildren(
    ...draft.files.map((file) => {
      const row = node('li')
      const remove = button('Kaldır', 'quiet remove-file')
      remove.setAttribute('aria-label', file.local.name + ' dosyasını kaldır')
      remove.disabled = draft.sending
      remove.addEventListener('click', () => {
        draft.files = draft.files.filter((item) => item !== file)
        updateComposer()
        byId('add-files').focus()
      })
      row.append(node('span', '', file.local.name), remove)
      return row
    }),
  )
  byId('compose-status').textContent = draft.status
  byId('prompt').readOnly = draft.sending
  byId('add-files').disabled = draft.sending
  byId('start-recording').disabled =
    draft.sending ||
    !!microphone ||
    !navigator.mediaDevices?.getUserMedia ||
    !window.MediaRecorder
  byId('mic-dictate').disabled = draft.sending || !!microphone?.recorder
  byId('send').disabled =
    draft.sending || !!microphone || (!draft.text.trim() && !draft.files.length)
}

function autoSizePrompt() {
  const el = byId('prompt')
  el.style.height = 'auto'
  el.style.height = Math.min(220, Math.max(48, el.scrollHeight)) + 'px'
}

function addFiles(files) {
  const draft = drafts.get(activeProject)
  if (!draft || draft.sending) return
  const before = draft.files.length; const tooLarge = []
  for (const file of files) {
    if (draft.files.length >= 8) {
      notice('Bir isteğe en fazla 8 dosya ekleyebilirsin.')
      break
    }
    if (file.name.length > 180) {
      notice('Dosya adı en fazla 180 karakter olabilir.')
      continue
    }
    if (file.size > maxUpload) tooLarge.push(file.name)
    else draft.files.push({ local: file })
  }
  if (tooLarge.length)
    notice('Dosya başına sınır 5 MB. Eklenemedi: ' + tooLarge.join(', '))
  updateComposer()
  return draft.files.length > before
}

async function sendPrompt(event) {
  event.preventDefault()
  const projectId = activeProject
  const draft = drafts.get(projectId)
  if (
    !draft ||
    draft.sending ||
    microphone ||
    (!draft.text.trim() && !draft.files.length)
  )
    return
  notice()
  const provider = selectedProvider()
  const config = currentConfig()
  if (
    !provider?.available ||
    (provider.id !== 'pool' &&
      (!config.model.trim() ||
        (provider.id === 'opencode' &&
          !/^[^/]+\/.+$/.test(config.model.trim())) ||
        (apiProviders.has(provider.id) && !config.key.trim())))
  ) {
    byId('model-settings').open = true
    byId('provider').focus()
    notice(
      !provider?.available
        ? 'Kullanılabilir bir sağlayıcı seç.'
        : provider.id === 'opencode'
          ? 'OpenCode modelini sağlayıcı/model biçiminde gir.'
          : 'Model adını ve API anahtarını gir.',
    )
    return
  }
  const outgoingText = draft.text.trim()
  const outgoingFiles = [...draft.files]
  const chat = {
    text: outgoingText,
    provider: provider.id,
    model: config.model.trim(),
    apiKey: apiProviders.has(provider.id) ? config.key.trim() : '',
    group: byId('group').value,
    freeOnly: byId('free-only').checked,
  }
  draft.sending = true
  draft.text = ''
  draft.files = []
  draft.status = ''
  draft.pending = {
    text: outgoingText,
    fileNames: outgoingFiles.map((f) => f.local.name),
    phase: outgoingFiles.length ? 'Ekler hazırlanıyor…' : 'Yanıt hazırlanıyor…',
  }
  byId('prompt').value = ''
  autoSizePrompt()
  updateComposer()
  byId('model-settings').open = false
  cancelMicrophone()
  renderHistory(
    currentDetails || { id: projectId, messages: [], jobs: [] },
    true,
  )
  try {
    for (const file of outgoingFiles) {
      if (!file.asset) {
        const response = await request(
          pathFor(projectId) +
            '/upload?name=' +
            encodeURIComponent(file.local.name),
          {
            method: 'POST',
            headers: {
              'Content-Type': file.local.type || 'application/octet-stream',
            },
            body: file.local,
          },
        )
        file.asset = await response.json()
      }
    }
    chat.attachments = outgoingFiles.map(({ asset }) => asset.id)
    if (draft.pending) draft.pending.phase = 'Yanıt hazırlanıyor…'
    if (activeProject === projectId) {
      renderHistory(
        currentDetails || { id: projectId, messages: [], jobs: [] },
        true,
      )
    }
    await json(pathFor(projectId) + '/chat', chat)
    draft.pending = null
    draft.status = ''
    if (activeProject === projectId) {
      await refreshProject(projectId)
      const last = byId('messages').lastElementChild
      if (last) last.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  } catch (error) {
    draft.pending = null
    draft.text = outgoingText
    draft.files = outgoingFiles
    draft.status = friendlyError(error)
    if (activeProject === projectId) {
      byId('prompt').value = draft.text
      autoSizePrompt()
      await refreshProject(projectId)
    }
  } finally {
    draft.sending = false
    if (activeProject === projectId) updateComposer()
  }
}

let clipTimer
function renderMic(message = '') {
  const dictating = !!microphone?.recognition
  const recording = !!microphone?.recorder
  const stateEl = byId('mic-state')
  stateEl.textContent = message
  stateEl.hidden = !message
  const dictateBtn = byId('mic-dictate')
  dictateBtn.dataset.active = dictating ? 'true' : 'false'
  dictateBtn.setAttribute('aria-pressed', String(dictating))
  dictateBtn.title = dictating ? 'Dikteyi durdur' : 'Konuşarak yaz (Mikrofon)'
  byId('clip-bar').hidden = !recording && !recorded
  byId('clip-indicator').hidden = !recording
  byId('stop-mic').hidden = !recording
  byId('attach-recording').hidden = !recorded
  byId('discard-recording').hidden = !recorded
  const preview = byId('recording-preview')
  preview.hidden = !recorded
  if (recorded && preview.getAttribute('src') !== recorded.url)
    preview.src = recorded.url
  if (!recorded && preview.hasAttribute('src')) {
    preview.pause()
    preview.removeAttribute('src')
    preview.load()
  }
  updateComposer()
}

function dropRecording() {
  if (recorded) URL.revokeObjectURL(recorded.url)
  recorded = undefined
}

function cancelMicrophone() {
  clearInterval(clipTimer)
  const session = microphone
  microphone = undefined
  if (session?.recognition) {
    session.recognition.onend = null
    try {
      session.recognition.abort()
    } catch {
      /* Already stopped. */
    }
  }
  if (session?.recorder?.state === 'recording') session.recorder.stop()
  session?.stream?.getTracks().forEach((track) => track.stop())
  dropRecording()
  renderMic('')
}

function toggleDictation() {
  if (microphone?.recognition) {
    stopMicrophone()
    return
  }
  if (microphone) return
  if (!speechSupport) {
    renderMic('Bu tarayıcıda dikte desteklenmiyor.')
    return
  }
  const projectId = activeProject
  const draft = drafts.get(projectId)
  if (!draft) return
  const baseText = byId('prompt').value.trimEnd()
  const recognition = new speechSupport()
  const session = { recognition, baseText, finalText: '', message: '' }
  recognition.lang = 'tr-TR'
  recognition.continuous = true
  recognition.interimResults = true
  microphone = session
  recognition.onresult = (event) => {
    if (microphone !== session || activeProject !== projectId) return
    let finalChunk = ''
    let interimChunk = ''
    for (let i = 0; i < event.results.length; i++) {
      const piece = event.results[i][0].transcript.trim()
      if (!piece) continue
      if (event.results[i].isFinal)
        finalChunk += (finalChunk ? ' ' : '') + piece
      else interimChunk += (interimChunk ? ' ' : '') + piece
    }
    session.finalText = finalChunk
    const combined = [session.baseText, finalChunk, interimChunk]
      .filter(Boolean)
      .join(' ')
    draft.text = combined
    byId('prompt').value = combined
    autoSizePrompt()
    updateComposer()
  }
  recognition.onerror = (event) => {
    session.message =
      event.error === 'not-allowed'
        ? 'Mikrofon izni reddedildi.'
        : 'Dikte durduruldu.'
    if (microphone === session) renderMic(session.message)
  }
  recognition.onend = () => {
    if (microphone !== session) return
    microphone = undefined
    if (session.finalText) {
      draft.text = [session.baseText, session.finalText]
        .filter(Boolean)
        .join(' ')
      byId('prompt').value = draft.text
      autoSizePrompt()
    }
    renderMic(session.message || '')
    byId('prompt').focus()
  }
  try {
    recognition.start()
    renderMic('Dinliyor…')
  } catch {
    microphone = undefined
    renderMic('Dikte başlatılamadı.')
  }
}

async function startRecording() {
  if (
    microphone ||
    !navigator.mediaDevices?.getUserMedia ||
    !window.MediaRecorder
  )
    return
  dropRecording()
  const session = { chunks: [], bytes: 0, tooLarge: false, error: '' }
  microphone = session
  renderMic('Mikrofon hazırlanıyor…')
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (microphone !== session) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    session.stream = stream
    const supportedType = [
      'audio/webm;codecs=opus',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ].find((type) => MediaRecorder.isTypeSupported(type))
    const recorder = supportedType
      ? new MediaRecorder(stream, { mimeType: supportedType })
      : new MediaRecorder(stream)
    session.recorder = recorder
    recorder.ondataavailable = ({ data }) => {
      if (!data.size || microphone !== session) return
      session.bytes += data.size
      if (session.bytes > maxUpload) {
        session.tooLarge = true
        if (recorder.state === 'recording') recorder.stop()
      } else session.chunks.push(data)
    }
    recorder.onerror = () => {
      session.error = 'Ses kaydedilemedi.'
      if (recorder.state === 'recording') recorder.stop()
    }
    recorder.onstop = () => {
      clearInterval(clipTimer)
      stream.getTracks().forEach((track) => track.stop())
      if (microphone !== session) return
      microphone = undefined
      if (session.error || session.tooLarge || !session.bytes) {
        renderMic(
          session.error ||
            (session.tooLarge
              ? 'Kayıt 5 MB sınırını aştı.'
              : 'Kayıt boş.'),
        )
        return
      }
      const type =
        (recorder.mimeType || session.chunks[0]?.type || 'audio/webm')
          .split(';')[0]
          .trim()
          .toLowerCase()
      const extension =
        {
          'audio/mp4': 'm4a',
          'audio/ogg': 'ogg',
          'audio/webm': 'webm',
          'audio/wav': 'wav',
        }[type] || 'webm'
      const name =
        'ses-kaydi-' +
        new Date().toISOString().replace(/[:.]/g, '-') +
        '.' +
        extension
      const file = new File(session.chunks, name, { type })
      recorded = { file, url: URL.createObjectURL(file) }
      renderMic('')
      byId('attach-recording').focus()
    }
    const started = performance.now()
    byId('clip-time').textContent = '00:00'
    clipTimer = setInterval(() => {
      const secs = Math.floor((performance.now() - started) / 1000)
      byId('clip-time').textContent =
        String(Math.floor(secs / 60)).padStart(2, '0') +
        ':' +
        String(secs % 60).padStart(2, '0')
    }, 250)
    recorder.start(500)
    renderMic('')
    byId('stop-mic').focus()
  } catch {
    clearInterval(clipTimer)
    session.stream?.getTracks().forEach((track) => track.stop())
    if (microphone === session) {
      microphone = undefined
      renderMic('Mikrofon açılamadı.')
    }
  }
}

function stopMicrophone() {
  if (microphone?.recognition) {
    try {
      microphone.recognition.stop()
    } catch {
      /* Already stopping. */
    }
    return
  }
  if (microphone?.recorder?.state === 'recording') {
    microphone.recorder.stop()
    return
  }
  microphone = undefined
  renderMic('')
}

function openProjectDialog() {
  const dialog = byId('project-dialog')
  byId('project-form').reset()
  byId('project-error').hidden = true
  dialog.showModal()
}

async function createProject(event) {
  event.preventDefault()
  const field = byId('project-name')
  if (!field.value.trim()) {
    field.setCustomValidity('Proje adını gir.')
    field.reportValidity()
    return
  }
  const submit = byId('create-project')
  const cancel = byId('cancel-project')
  const errorNode = byId('project-error')
  submit.disabled = true
  cancel.disabled = true
  field.readOnly = true
  errorNode.hidden = true
  try {
    const project = await json('/api/projects', { name: field.value.trim() })
    state.projects.unshift(project)
    byId('project-dialog').close()
    mobileProjects(false)
    notice()
    selectProject(project.id)
    byId('prompt').focus()
  } catch (error) {
    errorNode.textContent = friendlyError(error)
    errorNode.hidden = false
  } finally {
    submit.disabled = false
    cancel.disabled = false
    field.readOnly = false
  }
}

byId('login-form').addEventListener('submit', (event) => {
  event.preventDefault()
  token = byId('token').value.trim()
  byId('token').value = ''
  saveToken(token)
  void connect()
})
byId('project-toggle').addEventListener('click', () => {
  mobileProjects(
    byId('project-toggle').getAttribute('aria-expanded') !== 'true',
  )
})
byId('project-form').addEventListener('submit', createProject)
byId('new-project').addEventListener('click', openProjectDialog)
byId('first-project').addEventListener('click', openProjectDialog)
byId('cancel-project').addEventListener('click', () =>
  byId('project-dialog').close(),
)
byId('project-dialog').addEventListener('cancel', (event) => {
  if (byId('create-project').disabled) event.preventDefault()
})
closeOnBackdrop(byId('project-dialog'))
closeOnBackdrop(byId('media-dialog'))
byId('close-media-dialog').addEventListener('click', () =>
  byId('media-dialog').close(),
)
byId('media-dialog').addEventListener('close', () => {
  byId('media-dialog-body')
    .querySelectorAll('audio, video')
    .forEach((m) => {
      m.pause()
      m.removeAttribute('src')
      m.load()
    })
  byId('media-dialog-body').replaceChildren()
})
document.addEventListener('click', (event) => {
  const settings = byId('model-settings')
  if (settings.open && !settings.contains(event.target)) settings.open = false
})
byId('shutdown-button').addEventListener('click', async () => {
  const btn = byId('shutdown-button')
  btn.disabled = true
  try {
    clearTimeout(pollTimer)
    cancelMicrophone()
    await request('/api/shutdown', { method: 'POST' })
    showScreen('login')
    byId('model-settings').hidden = true
    btn.hidden = true
    notice('Medya Stüdyosu kapatıldı. Bu sekmeyi kapatabilirsiniz.')
    window.close()
  } catch (error) {
    btn.disabled = false
    notice(friendlyError(error))
  }
})
byId('project-name').addEventListener('input', () =>
  byId('project-name').setCustomValidity(''),
)
byId('provider').addEventListener('change', renderSettings)
byId('model').addEventListener('input', () => {
  currentConfig().model = byId('model').value
})
byId('api-key').addEventListener('input', () => {
  currentConfig().key = byId('api-key').value
})
byId('model-settings').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && byId('model-settings').open) {
    byId('model-settings').open = false
    byId('model-settings').querySelector('summary').focus()
  }
})
byId('prompt').addEventListener('input', () => {
  const draft = drafts.get(activeProject)
  if (!draft) return
  draft.text = byId('prompt').value
  draft.status = ''
  autoSizePrompt()
  updateComposer()
})
byId('prompt').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    if (!byId('send').disabled) byId('composer').requestSubmit()
  }
})
byId('composer').addEventListener('submit', sendPrompt)
byId('add-files').addEventListener('click', () => byId('file-input').click())
byId('file-input').addEventListener('change', () => {
  addFiles(byId('file-input').files)
  byId('file-input').value = ''
})
byId('mic-dictate').addEventListener('click', toggleDictation)
byId('start-recording').addEventListener('click', startRecording)
byId('stop-mic').addEventListener('click', stopMicrophone)
byId('attach-recording').addEventListener('click', () => {
  if (!recorded) return
  if (!addFiles([recorded.file])) return
  cancelMicrophone()
  byId('prompt').focus()
})
byId('discard-recording').addEventListener('click', () => {
  dropRecording()
  renderMic('')
  byId('prompt').focus()
})
window.addEventListener('pagehide', () => {
  cancelMicrophone()
  clearPreviewCache()
})
void connect()

