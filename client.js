window.__ModuleLoader__.load({
  id: 'dsh-archive-manager',
  factory(require) {
    const React = require('react')
    const { createElement: h, useState, useRef, useEffect, useMemo, useSyncExternalStore } = React
    const ns = 'dsh-archive-manager'
    const endpoint = 'workspace/unarchiveSession'
    const zh = {
      title: '已归档会话', search: '搜索已归档会话', time: '最后更新',
      restore: '恢复', pending: '恢复中…', done: '已恢复', failed: '恢复失败，请重试', denied: '无恢复权限',
      empty: '暂无已归档会话', none: '未找到匹配的会话', close: '关闭', untitled: '未命名会话',
      emptyHint: '归档此工作区的会话后，可以在这里查看和恢复。', noneHint: '试试其他关键词，或清空搜索框。',
      today: '今天', yesterday: '昨天', unknown: '日期未知', more: '加载更多', end: '已显示全部 {n} 条会话',
      otherPending: '另一个工作区正在恢复会话，请稍候。',
      unavailable: '工作区不可用，请关闭后重试', loading: '正在同步工作区…', changed: '会话状态已变化，请刷新列表',
    }
    const en = {
      title: 'Archived sessions', search: 'Search archived sessions', time: 'Last updated',
      restore: 'Restore', pending: 'Restoring…', done: 'Restored', failed: 'Restore failed. Try again.', denied: 'No permission to restore',
      empty: 'No archived sessions', none: 'No matching sessions', close: 'Close', untitled: 'Untitled session',
      emptyHint: 'Sessions you archive in this workspace will appear here for review and recovery.', noneHint: 'Try another keyword or clear the search field.',
      today: 'Today', yesterday: 'Yesterday', unknown: 'Unknown date', more: 'Load more', end: 'Showing all {n} sessions',
      otherPending: 'Restoring a session in another workspace. Please wait.',
      unavailable: 'Workspace unavailable. Close and try again.', loading: 'Syncing workspace…', changed: 'Session changed. Refresh the list.',
    }

    function archivedRows(workspace, archivedIds, byId, fallback) {
      const archived = new Set(archivedIds)
      const rows = []
      for (const id of workspace?.sessionIds ?? []) {
        if (!archived.has(id)) continue
        const item = byId[id]
        if (!item || item.blank || ['side', 'subagent'].includes(item.origin)) continue
        rows.push({ id, title: item.displayTitle?.trim() || item.title?.trim() || fallback, time: item.updatedAt })
      }
      return rows.sort((a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity))
    }

    const batch = 20
    function localDay(time) {
      const date = new Date(time)
      if (!Number.isFinite(time) || !Number.isFinite(date.getTime())) return null
      return date.setHours(0, 0, 0, 0)
    }

    function dayLabel(day, today, locale, t) {
      if (day === null) return t('unknown')
      if (day === today) return t('today')
      const previous = new Date(today)
      previous.setDate(previous.getDate() - 1)
      if (day === previous.getTime()) return t('yesterday')
      const date = new Date(day)
      return date.toLocaleDateString(locale, {
        year: date.getFullYear() === new Date(today).getFullYear() ? undefined : 'numeric',
        month: 'long', day: 'numeric', weekday: 'long',
      })
    }

    // Count the whole filtered day, but mount only the visible prefix of its rows.
    function groupRows(rows, query, limit = batch) {
      const term = query.trim().toLowerCase()
      const groups = new Map()
      let total = 0
      for (const row of rows) {
        if (term && !row.title.toLowerCase().includes(term)) continue
        const day = localDay(row.time)
        if (!groups.has(day) && total < limit) groups.set(day, { day, count: 0, items: [] })
        const group = groups.get(day)
        if (group) group.count++
        if (total < limit) group.items.push(row)
        total++
      }
      return { groups: [...groups.values()], total, more: total > limit }
    }

    function createRestore(ctx) {
      const listeners = new Set()
      let active = null
      function publish(value) {
        active = value
        for (const notify of listeners) notify()
      }
      async function run(workspaceId, row) {
        if (active) return
        const { id } = row
        const state = ctx.workspaces.list.getSnapshot()
        const workspace = state.items.find(w => w.workspaceId === workspaceId)
        const result = key => ({ workspaceId, id, title: row.title, key })
        publish(result('pending'))
        try {
          if (!workspace?.sessionIds.includes(id) || !state.archivedSessionIds.includes(id)) return result('changed')
          if (!ctx.remoteAccess.source('session', id, endpoint).getSnapshot()) return result('denied')
          await ctx.uiWorkspace.unarchiveSession(id)
          return result('done')
        } catch {
          return result('failed')
        } finally {
          publish(null)
        }
      }
      return { run, getSnapshot: () => active, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) } }
    }

    function useStore(source) {
      const subscribe = useMemo(() => notify => source.subscribe(notify), [source])
      return useSyncExternalStore(subscribe, () => source.getSnapshot())
    }

    const css = `
      dialog.dam {pointer-events:auto;margin:auto;padding:0;border:1px solid var(--dsw-alias-border-l4);border-radius:18px;
        background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;
        width:min(640px,94vw);max-height:88dvh;overflow:hidden;--line:1px solid var(--dsw-alias-border-l4);
        --muted:var(--dsw-alias-label-secondary);--accent:var(--dsw-alias-state-business-primary);
        font-family:system-ui,'Microsoft YaHei',sans-serif;line-height:1.5;font-variant-numeric:tabular-nums}
      .dam::backdrop {background:var(--dsw-alias-bg-mask-1)}
      .dam section {display:flex;flex-direction:column;max-height:87dvh;padding:18px 24px 0;box-sizing:border-box}
      .dam header {display:flex;align-items:center;gap:8px}
      .dam header {margin-bottom:14px;flex:none}.dam h2 {display:flex;align-items:center;min-width:0;gap:12px;margin:0;font-size:17px;font-weight:600;flex:1}
      .dam h2 strong {font-weight:inherit;flex:none}.dam h2 span {color:var(--muted);font-size:13px;font-weight:400;padding-left:12px;border-left:var(--line)}
      .dam h2 span,.dam .subject,.dam .notice {white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dam input,.dam button {font:inherit;color:inherit;background:transparent;border:var(--line);border-radius:8px;padding:5px 8px;min-height:32px}
      .dam button {cursor:pointer;border:0;min-width:32px}.dam button:disabled {opacity:.45;cursor:default}
      .dam button:hover:not(:disabled) {background:var(--dsw-alias-interactive-bg-hover)}
      .dam :focus-visible {outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
      .dam header button {display:grid;place-items:center;line-height:1;color:var(--muted)}
      .dam .search {position:relative;display:flex;align-items:center;flex:none}
      .dam .search svg {position:absolute;left:12px;color:var(--muted);pointer-events:none}
      .dam input[type=search] {box-sizing:border-box;width:100%;height:38px;padding:0 12px 0 37px;border-radius:10px;
        background:color-mix(in srgb,currentColor 3%,transparent)}
      .dam input[type=search]:focus {outline:none;border-color:color-mix(in srgb,var(--accent) 52%,var(--dsw-alias-border-l4));
        box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 9%,transparent);background:transparent}
      .dam input[type=search]::placeholder {color:var(--muted)}
      .dam .empty {display:grid;justify-items:center;gap:5px;text-align:center;padding:clamp(20px,5vh,44px) 8px clamp(32px,7vh,60px)}
      .dam .empty svg {color:var(--muted);margin-bottom:8px}.dam .empty strong {font-size:15px;font-weight:600}
      .dam .empty span {color:var(--muted);font-size:13px;max-width:38ch;text-wrap:pretty}
      .dam .list {overflow:auto;min-height:0;max-height:64dvh;margin:10px -6px 0;overscroll-behavior:contain;scroll-padding-top:40px;scrollbar-width:thin}
      .dam .day + .day {margin-top:10px}
      .dam h3 {position:sticky;top:0;z-index:1;margin:0;display:flex;align-items:center;gap:7px;padding:10px 8px;
        font-size:13px;font-weight:600;color:var(--muted);background:var(--dsw-alias-bg-layer-2)}
      .dam h3 span {font-weight:400;font-size:12px}.dam h3::after {content:'';flex:1;border-top:var(--line);margin-left:5px}
      .dam ul {list-style:none;margin:0;padding:0}.dam li {display:grid;grid-template-columns:18px minmax(0,1fr) auto auto;
        align-items:center;gap:12px;padding:6px 5px 6px 9px;border-radius:10px}
      .dam li>svg,.dam time,.dam .end {color:var(--muted)}.dam time,.dam .end {font-size:12px}
      .dam li:is(:hover,:focus-within) {background:var(--dsw-alias-interactive-bg-hover)}
      .dam li button {display:flex;align-items:center;gap:5px;font-size:13px;color:var(--muted);font-weight:500}
      .dam li:is(:hover,:focus-within) button:enabled {color:var(--dsw-alias-link)}
      .dam .end {text-align:center;padding:14px 0 18px}.dam .end button {color:var(--dsw-alias-link)}
      .dam .notice:not(:empty) {padding:8px 0 12px;font-size:13px;flex:none}
      .dam [role=alert] {color:var(--dsw-alias-state-error-primary)}
      @media(max-width:500px){.dam section {padding:12px 14px 0}.dam h2 {gap:8px;font-size:16px}.dam h2 span {padding-left:8px}
        .dam li {grid-template-columns:18px minmax(0,1fr) auto;gap:2px 8px}.dam time {grid-column:2}.dam li button {grid-column:3;grid-row:1/3;max-width:100px;min-height:40px}}
    `

    function glyph(path, size = 16) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: path }))
    }

    function ArchiveBox() {
      return h('svg', { width: 56, height: 48, viewBox: '0 0 56 48', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M9 23l6-10h26l6 10M9 23v16q0 3 3 3h32q3 0 3-3V23', fill: 'currentColor', fillOpacity: .06 }),
        h('path', { d: 'M17 23V8q0-3 3-3h16q3 0 3 3v15', fill: 'var(--dsw-alias-bg-layer-2)' }),
        h('path', { d: 'M22 11h12m-12 5h8', stroke: 'var(--accent)' }),
        h('path', { d: 'M9 23h12l2 5h10l2-5h12M24 34h8' }))
    }

    function apply(ctx) {
      for (const [lang, dict] of Object.entries({ zh, en })) ctx.effect(() => ctx.locale.register(ns, lang, dict))
      const t = ctx.locale.bind(ns)
      const restore = createRestore(ctx)
      let target = null
      const listeners = new Set()
      function select(value) {
        target = value
        for (const notify of listeners) notify()
      }
      const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }

      function RestoreButton({ row, busy, run }) {
        const access = useMemo(() => ctx.remoteAccess.source('session', row.id, endpoint), [row.id])
        const allowed = useStore(access)
        const label = t(!allowed ? 'denied' : busy === row.id ? 'pending' : 'restore')
        return h('button', { disabled: !allowed || busy !== null, onClick: () => run(row), 'aria-label': `${label} · ${row.title}` },
          allowed && glyph('M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3', 15), label)
      }

      function ArchiveDialog({ workspaceId, displayTitle }) {
        const dialog = useRef(null)
        const list = useRef(null)
        const [query, setQuery] = useState('')
        const [limit, setLimit] = useState(batch)
        const [today, setToday] = useState(() => localDay(Date.now()))
        const sentinel = useRef(null)
        const active = useStore(restore)
        const busy = active?.id ?? null
        const notice = useStore(feedback)
        const state = useStore(ctx.workspaces.list)
        const sessions = useStore(ctx.sessions.list)
        const locale = useStore(ctx.locale).active
        const workspace = state.items.find(w => w.workspaceId === workspaceId)
        const ready = state.phase === 'ready' && state.state !== 'loading'
        const rows = useMemo(() => archivedRows(workspace, state.archivedSessionIds, sessions.byId, t('untitled')),
          [workspace, state.archivedSessionIds, sessions.byId, locale])
        const { groups, total, more } = useMemo(() => groupRows(rows, query, limit), [rows, query, limit])
        const clock = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), [locale])
        const loadMore = () => setLimit(limit + batch)
        useEffect(() => {
          const el = dialog.current
          el.showModal()
          el.querySelector('input').focus()
          return () => el.close()
        }, [])
        useEffect(() => {
          const midnight = new Date(today)
          midnight.setDate(midnight.getDate() + 1)
          const timer = setTimeout(() => setToday(localDay(Date.now())), midnight.getTime() - Date.now() + 100)
          return () => clearTimeout(timer)
        }, [today])
        useEffect(() => { list.current.scrollTop = 0 }, [query])
        useEffect(() => {
          if (!ready || !more || !sentinel.current || typeof IntersectionObserver === 'undefined') return
          let live = true
          const observer = new IntersectionObserver(entries => {
            if (live && entries.some(entry => entry.isIntersecting)) setLimit(limit + batch)
          }, { root: list.current, rootMargin: '0px 0px 80px' })
          observer.observe(sentinel.current)
          return () => { live = false; observer.disconnect() }
        }, [ready, more, limit, query])

        async function run(row) {
          feedback.set(null)
          const result = await restore.run(workspaceId, row)
          if (result && target?.workspaceId === workspaceId) feedback.set(result)
        }
        const close = () => select(null)
        const empty = !ready ? 'loading' : !workspace ? 'unavailable' : query.trim() ? 'none' : 'empty'
        return h('dialog', { className: 'dam', ref: dialog, 'aria-labelledby': 'dam-title', onCancel: close,
          onClick: event => { if (event.target === dialog.current) close() } },
          h('style', null, css), h('section', null,
            h('header', null, h('h2', { id: 'dam-title' }, h('strong', null, t('title')), h('span', { title: displayTitle }, displayTitle)),
              h('button', { onClick: close, 'aria-label': t('close') }, glyph('M6 6l12 12M18 6L6 18', 18))),
            h('div', { className: 'search' }, glyph('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5L21 21', 17),
              h('input', { type: 'search', value: query, placeholder: t('search'), 'aria-label': t('search'),
                onChange: e => { setQuery(e.target.value); setLimit(batch); feedback.set(null) } })),
            h('div', { ref: list, className: 'list' }, !ready || !total ? h('div', { className: 'empty', role: 'status' },
              empty === 'empty' && h(ArchiveBox), empty === 'none' && h(ArchiveIcon), h('strong', null, t(empty)),
              (empty === 'empty' || empty === 'none') && h('span', null, t(`${empty}Hint`))) :
              groups.map(({ day, count, items }) => h('div', { key: day ?? 'unknown', className: 'day' },
                h('h3', null, dayLabel(day, today, locale, t), h('span', null, `· ${count}`)),
                h('ul', null, items.map(row => h('li', { key: row.id },
                  glyph('M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 9h8M8 13h5', 17),
                  h('span', { className: 'subject', title: row.title }, row.title),
                  h('time', { title: t('time') }, day === null ? '—' : clock.format(row.time)),
                  h(RestoreButton, { row, busy, run }))))),
              ),
              ready && total > 0 && h('div', { className: 'end', ref: sentinel }, more
                ? h('button', { onClick: loadMore }, t('more')) : t('end', { n: total }))),
            h('div', { className: 'notice', role: notice && notice.key !== 'done' ? 'alert' : 'status' },
              active ? t(active.workspaceId === workspaceId ? 'pending' : 'otherPending') : notice && `${t(notice.key)} · ${notice.title}`)))
      }

      const feedback = {
        value: null, subscribe, getSnapshot: () => feedback.value,
        set(value) { feedback.value = value; for (const notify of listeners) notify() },
      }
      function ArchiveIcon() {
        return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('path', { d: 'M3 4h18v4H3zM5 8v11h5M19 8v2M9 11h3M19 19l3 3' }),
          h('circle', { cx: 16, cy: 16, r: 4 }))
      }
      function Overlay() {
        const current = useSyncExternalStore(subscribe, () => target)
        return current && h(ArchiveDialog, { ...current, key: current.workspaceId })
      }
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: ns }, Overlay))
      ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: ns }, ArchiveIcon))
      ctx.effect(() => ctx.contextMenus.register({
        id: ns, target: 'workspace', order: 150,
        resolve: ({ workspaceId, displayTitle }) => [{
          id: 'browse', label: t('title'), icon: { key: ns },
          run: () => { feedback.set(null); select({ workspaceId, displayTitle }) },
        }],
      }))
    }
    return { inject: ['slots', 'locale', 'contextMenus', 'uiWorkspace', 'workspaces', 'sessions', 'remoteAccess'],
      apply, archivedRows, groupRows, dayLabel, createRestore }
  },
})
