import { create } from 'zustand'
import type { Session, SessionOverview } from './sessionHistory'

const key = 'california-speed-history-v1'

function readLocal(): SessionOverview[] {
  try { return JSON.parse(localStorage.getItem(key) ?? '[]') as SessionOverview[] }
  catch { return [] }
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('california-speed-replays', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('sessions', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('sessions', mode)
      const result = request(transaction.objectStore('sessions'))
      transaction.oncomplete = () => resolve(result.result)
      transaction.onabort = () => reject(transaction.error)
      transaction.onerror = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export const useHistory = create<{ sessions: SessionOverview[] }>(() => ({ sessions: readLocal() }))
const current = new Map<string, Session>()

export async function saveSession(session: Session) {
  current.set(session.id, session)
  const { events: _events, ...overview } = session
  const sessions = [overview, ...useHistory.getState().sessions.filter(item => item.id !== session.id)]
  useHistory.setState({ sessions })
  const results = await Promise.allSettled([
    Promise.resolve().then(() => localStorage.setItem(key, JSON.stringify(sessions.slice(0, 80)))),
    transact('readwrite', store => store.put(session)).then(() => { current.delete(session.id) }),
  ])
  if (results[1].status === 'rejected') return 'Replay available until this page closes.'
  if (results[0].status === 'rejected') return 'Statistics saved in the replay library.'
  return ''
}

export async function hydrateHistory() {
  try {
    const sessions = await transact('readonly', store => store.getAll() as IDBRequest<Session[]>)
    const merged = new Map(useHistory.getState().sessions.map(session => [session.id, session]))
    for (const { events: _events, ...overview } of sessions) merged.set(overview.id, overview)
    useHistory.setState({ sessions: [...merged.values()].sort((a, b) => b.date.localeCompare(a.date)) })
  } catch { /* Local summaries remain available. */ }
}
export const readReplay = async (id: string) => current.get(id) ?? transact('readonly', store => store.get(id) as IDBRequest<Session | undefined>)
