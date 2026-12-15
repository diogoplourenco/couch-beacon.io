import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Search from './pages/Search'
import Detail from './pages/Detail'
import Season from './pages/Season'
import Library from './pages/Library'
import ListPage from './pages/ListPage'
import Login from './pages/Login'
import DataPage from './pages/DataPage'
import Recap from './pages/Recap'
import Platforms from './pages/Platforms'
import HeroPage from './pages/HeroPage'
import Account from './pages/Account'
import Collections from './pages/Collections'
import { CollectionPage, UniversePage } from './pages/CollectionPage'
import PersonPage from './pages/Person'
import Upcoming from './pages/Upcoming'
import Tonight from './pages/Tonight'
import Stats from './pages/Stats'
import './features.css'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="search" element={<Search />} />
        <Route path="movie/:id" element={<Detail type="movie" />} />
        <Route path="tv/:id" element={<Detail type="tv" />} />
        <Route path="tv/:id/season/:n" element={<Season />} />
        <Route path="person/:id" element={<PersonPage />} />
        <Route path="upcoming" element={<Upcoming />} />
        <Route path="tonight" element={<Tonight />} />
        <Route path="stats" element={<Stats />} />
        <Route path="collections" element={<Collections />} />
        <Route path="collection/:id" element={<CollectionPage />} />
        <Route path="universe/:slug" element={<UniversePage />} />
        <Route path="library" element={<Library />} />
        <Route path="lists/:id" element={<ListPage />} />
        <Route path="login" element={<Login />} />
        <Route path="account" element={<Account />} />
        <Route path="data" element={<DataPage />} />
        <Route path="platforms" element={<Platforms />} />
        <Route path="recap" element={<Recap />} />
        <Route path="recap/:year" element={<Recap />} />
        <Route path="classe" element={<HeroPage />} />
        <Route path="*" element={<p className="empty">Página não encontrada.</p>} />
      </Route>
    </Routes>
  )
}
