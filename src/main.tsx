import { Activity, Bot, Club, Crosshair, Gamepad2, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-700.css'
import { hydrateHistory } from './analytics/storage'
import { Opponents } from './pages/Opponents'
import { Play } from './pages/Play'
import { Settings } from './pages/Settings'
import { Statistics } from './pages/Statistics'
import { Training } from './pages/Training'
import { preloadCards } from './rendering/cardArt'
import { setPaused, startSession } from './store/sessionRuntime'
import './styles.css'

const pages = [
  { title: 'Play', Icon: Gamepad2 }, { title: 'Training', Icon: Crosshair }, { title: 'Opponents', Icon: Bot },
  { title: 'Statistics', Icon: Activity }, { title: 'Settings', Icon: Settings2 },
] as const
type Page = typeof pages[number]['title']

function App() {
  const [page, setPage] = useState<Page>('Play')
  useEffect(() => { void hydrateHistory() }, [])
  const navigate = (next: Page) => {
    if (next !== 'Play') setPaused(true)
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  return <div className="app">
    <header className="site-header">
      <div className="header-inner">
        <button className="brand" onClick={() => navigate('Play')} aria-label="California Speed home"><span><Club size={22} fill="currentColor" /></span>
          <b>California<span>Speed</span></b></button>
        <nav aria-label="Main navigation">{pages.map(({ title, Icon }) =>
          <button className={page === title ? 'nav-current' : ''} key={title} onClick={() => navigate(title)} aria-current={page === title ? 'page' : undefined}>
            <Icon size={16} strokeWidth={1.7} /> <span>{title}</span></button>)}</nav>
        <span className="local-tag"><i /> LOCAL SESSION</span>
      </div>
    </header>
    <main className="container-main">
      {page === 'Play' && <Play onStats={() => navigate('Statistics')} />}
      {page === 'Training' && <Training onStart={() => navigate('Play')} />}
      {page === 'Opponents' && <Opponents />}
      {page === 'Statistics' && <Statistics onTrain={setup => { if (setup) { startSession(setup); navigate('Play') } else navigate('Training') }} />}
      {page === 'Settings' && <Settings />}
    </main>
    <footer className="site-footer"><span><Club size={14} /> California Speed</span><span>52 cards. Equal ranks. Simultaneous play.</span></footer>
  </div>
}

preloadCards()
createRoot(document.getElementById('root')!).render(<App />)
