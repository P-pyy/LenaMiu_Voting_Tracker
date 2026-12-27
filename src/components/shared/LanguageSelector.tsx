import { Globe } from 'lucide-react'
import { Check } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useLanguage, isValidAppLanguage } from '../../contexts/LanguageContext'

const languages = [
  { code: 'en', label: 'English' },
  { code: 'th', label: 'ภาษาไทย' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'zh', label: '中文（简体）' },
] as const

export default function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const selectorRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()
  const activeIndex = languages.findIndex(({ code }) => code === language)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !selectorRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus()
  }, [activeIndex, open])

  const handleOptionKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
      return
    }
    const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (direction !== 0) {
      event.preventDefault()
      const focusedIndex = optionRefs.current.findIndex(
        (option) => option === document.activeElement,
      )
      const currentIndex = focusedIndex >= 0 ? focusedIndex : activeIndex
      const nextIndex = (currentIndex + direction + languages.length) % languages.length
      optionRefs.current[nextIndex]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      optionRefs.current[event.key === 'Home' ? 0 : languages.length - 1]?.focus()
    }
  }

  const chooseLanguage = (code: string) => {
    if (!isValidAppLanguage(code)) {
      throw new Error(`Unsupported translation language: ${code}`)
    }
    setLanguage(code)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div className="dashboard-language-selector" ref={selectorRef}>
      <button
        ref={triggerRef}
        className="dashboard-language-trigger"
        type="button"
        aria-label={t('Translation language')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
      >
        <Globe size={14} aria-hidden="true" />
        <span>{language.toUpperCase()}</span>
      </button>
      {open && (
        <div
          className="dashboard-language-menu"
          id={listboxId}
          role="listbox"
          aria-label={t('Choose language')}
          onKeyDown={handleOptionKeyDown}
        >
          {languages.map(({ code, label }, index) => (
            <button
              key={code}
              ref={(element) => {
                optionRefs.current[index] = element
              }}
              className={
                code === language
                  ? 'dashboard-language-option is-selected'
                  : 'dashboard-language-option'
              }
              type="button"
              role="option"
              aria-selected={code === language}
              onClick={() => chooseLanguage(code)}
            >
              <span>{label}</span>
              {code === language && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
