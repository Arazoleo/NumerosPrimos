/**
 * Retratos dos exploradores usados nos botões de escolha da personalização.
 *
 * Desenham, em traço de nanquim, a mesma cabeça do boneco 3D
 * (scene/toon/ToonCharacter.tsx), então o botão e a prévia mostram o mesmo
 * personagem:
 *   Primo   → capuz de astronauta com aro e antena
 *   Cipher  → cabelo com coques, franja e óculos redondos
 *   Nexo    → capuz e máscara de ninja, faixa com pontas
 *   Crypton → elmo com penacho e sobrancelhas firmes
 * A cor-assinatura vem de `--char-accent` (definida no botão).
 */

import type { CharacterModel } from '../shared/protocol'

interface CharacterArtProps {
  readonly id: CharacterModel
}

const INK = '#272631'
const SKIN = '#eebc96'
const LINE = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

function Eyes({ y = 26 }: { readonly y?: number }): JSX.Element {
  return (
    <>
      <ellipse cx="19.5" cy={y} rx="1.9" ry="2.6" fill={INK} />
      <ellipse cx="28.5" cy={y} rx="1.9" ry="2.6" fill={INK} />
      <circle cx="20.2" cy={y - 1} r=".7" fill="#fff" />
      <circle cx="29.2" cy={y - 1} r=".7" fill="#fff" />
    </>
  )
}

function Smile(): JSX.Element {
  return (
    <>
      <path d="M21.8 31.2 Q24 33.4 26.2 31.2" fill="none" {...LINE} strokeWidth={1.6} />
      <ellipse cx="15.6" cy="30" rx="2.1" ry="1.2" fill="#f29b93" />
      <ellipse cx="32.4" cy="30" rx="2.1" ry="1.2" fill="#f29b93" />
    </>
  )
}

export function CharacterIcon({ id }: CharacterArtProps): JSX.Element {
  return (
    <svg viewBox="0 0 48 48" className="pvo-char-icon" aria-hidden="true">
      {id === 'primo' && (
        <>
          <line x1="24" y1="9" x2="24" y2="3.5" {...LINE} />
          <circle cx="24" cy="3.5" r="2.6" fill="var(--char-accent)" {...LINE} strokeWidth={1.6} />
          <circle cx="24" cy="26" r="16" fill="var(--char-accent)" {...LINE} />
          <circle cx="24" cy="27" r="12" fill="#f6f2e5" {...LINE} />
          <circle cx="24" cy="27.5" r="10" fill={SKIN} {...LINE} strokeWidth={1.4} />
          <Eyes y={26.5} />
          <Smile />
        </>
      )}
      {id === 'cipher' && (
        <>
          <circle cx="10.5" cy="11.5" r="5" fill="#5b3a2c" {...LINE} />
          <circle cx="37.5" cy="11.5" r="5" fill="#5b3a2c" {...LINE} />
          <circle cx="24" cy="26" r="15" fill={SKIN} {...LINE} />
          <path d="M9.4 24 C9 13 16 9.5 24 9.5 C32 9.5 39 13 38.6 24 C35 18 31 16.6 24 18.4 C17 16.6 13 18 9.4 24 Z" fill="#5b3a2c" {...LINE} />
          <Eyes />
          <circle cx="19.5" cy="26" r="4.4" fill="none" {...LINE} strokeWidth={1.6} />
          <circle cx="28.5" cy="26" r="4.4" fill="none" {...LINE} strokeWidth={1.6} />
          <line x1="23.9" y1="26" x2="24.1" y2="26" {...LINE} strokeWidth={1.6} />
          <Smile />
          <path d="M14 40.5 Q24 44 34 40.5" fill="none" stroke="var(--char-accent)" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {id === 'nexo' && (
        <>
          <path d="M37 17 L44.5 13 M37.5 19.5 L45 19" fill="none" stroke="var(--char-accent)" strokeWidth="3" strokeLinecap="round" />
          <circle cx="24" cy="26" r="15.5" fill="#2f4a3a" {...LINE} />
          <path d="M11.2 23 Q24 19.6 36.8 23 L36.4 29.4 Q24 31.6 11.6 29.4 Z" fill={SKIN} {...LINE} strokeWidth={1.6} />
          <path d="M10 19.5 Q24 14 38 19.5" fill="none" stroke="var(--char-accent)" strokeWidth="3.4" strokeLinecap="round" />
          <Eyes y={25.8} />
          <path d="M16.6 22.6 L22 23.6 M31.4 22.6 L26 23.6" {...LINE} strokeWidth={1.6} />
        </>
      )}
      {id === 'crypton' && (
        <>
          <path d="M24 9 C30 3 37 5 38 10 C33 8.6 29 9.6 26 12" fill="var(--char-accent)" {...LINE} strokeWidth={1.6} />
          <circle cx="24" cy="27" r="14.5" fill={SKIN} {...LINE} />
          <path d="M9 25 C9 14 15.5 10 24 10 C32.5 10 39 14 39 25 Z" fill="#8a7bd8" {...LINE} />
          <path d="M8 25 H40" {...LINE} stroke="#d8b25a" strokeWidth={3.4} />
          <path d="M8 25 H40" fill="none" {...LINE} strokeWidth={1.2} />
          <rect x="22.6" y="24" width="2.8" height="7" rx="1" fill="#d8b25a" {...LINE} strokeWidth={1.3} />
          <Eyes y={29.5} />
          <path d="M16.4 26.6 L22 28 M31.6 26.6 L26 28" {...LINE} strokeWidth={1.7} />
          <path d="M21.8 34.2 Q24 35.8 26.2 34.2" fill="none" {...LINE} strokeWidth={1.5} />
        </>
      )}
    </svg>
  )
}
