import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { SearchField } from '../ui/SearchField'
import { Button } from '../ui/Button'
import { useAuth } from '../../contexts/AuthContext'
import logoSrc from '../../assets/logo.svg'

export function Header() {
  const { user, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const isLoggedIn = !loading && !!user
  const userName   = user?.user_metadata?.full_name ?? user?.email ?? 'Minha conta'

  async function handleLogout() {
    await signOut()
    navigate('/')
  }

  const loggedInNav = (
    <>
      <Link
        to="/perfil"
        className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors"
      >
        <span className="material-icons text-[20px]">account_circle</span>
        {userName}
      </Link>
      <Button variant="ghost" onClick={handleLogout}>
        Sair
      </Button>
    </>
  )

  const loggedOutNav = (
    <>
      <button
        onClick={() => navigate('/auth?tab=register')}
        className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors cursor-pointer"
      >
        <span className="material-icons text-[20px]">account_circle</span>
        Cadastro
      </button>
      <button
        onClick={() => navigate('/auth')}
        className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors cursor-pointer"
      >
        <span className="material-icons text-[20px]">login</span>
        Login
      </button>
    </>
  )

  return (
    <header className="bg-white shadow-elevation-1 sticky top-0 z-40">
      <div className="max-w-[1480px] mx-auto px-md md:px-lg flex items-center justify-between h-[92px] gap-md">
        {/* Logo */}
        <a href="/" className="shrink-0">
          <img src={logoSrc} alt="Hermex Locadora" className="h-[60px] w-auto" />
        </a>

        {/* Search — hidden on mobile */}
        <div className="hidden md:flex flex-1 max-w-[400px]">
          <SearchField className="w-full" />
        </div>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-md">
          {isLoggedIn ? loggedInNav : loggedOutNav}
        </nav>

        {/* Mobile hamburger */}
        <button
          className="md:hidden flex items-center text-neutral-text"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Menu"
        >
          <span className="material-icons text-[28px]">{menuOpen ? 'close' : 'menu'}</span>
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden bg-white border-t border-neutral-divisor px-md py-md flex flex-col gap-md">
          <SearchField />
          {isLoggedIn ? (
            <>
              <Link
                to="/perfil"
                className="flex items-center gap-xs font-inter text-body-md text-neutral-text"
                onClick={() => setMenuOpen(false)}
              >
                <span className="material-icons text-[20px]">account_circle</span>
                {userName}
              </Link>
              <Button variant="ghost" onClick={handleLogout} className="w-full">
                Sair
              </Button>
            </>
          ) : (
            <>
              <button
                onClick={() => { navigate('/auth?tab=register'); setMenuOpen(false) }}
                className="flex items-center gap-xs font-inter text-body-md text-neutral-text"
              >
                <span className="material-icons text-[20px]">account_circle</span>
                Cadastro
              </button>
              <button
                onClick={() => { navigate('/auth'); setMenuOpen(false) }}
                className="flex items-center gap-xs font-inter text-body-md text-neutral-text"
              >
                <span className="material-icons text-[20px]">login</span>
                Login
              </button>
            </>
          )}
        </div>
      )}
    </header>
  )
}
