import type { ReactNode } from 'react'

// Peças do tema de fantasia (mesas da quinta edição). Desenhos próprios, na cor do texto em volta (currentColor).
// `rotulo` vira nome acessível; sem ele o desenho é decorativo e quem usa escreve o estado em texto.
// Cheio/vazio e aceso/apagado mudam a forma, não só a cor.

type PropsPeca = { rotulo?: string; className?: string }

function Peca({ rotulo, className, viewBox = '0 0 24 24', children }: PropsPeca & { viewBox?: string; children: ReactNode }) {
  return (
    <svg viewBox={viewBox} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} {...(rotulo ? { role: 'img', 'aria-label': rotulo } : { 'aria-hidden': true })}>
      {children}
    </svg>
  )
}

// Espaço de magia. Cheia (disponível): pedra lapidada. Vazia (gasta): só o engaste, sem pedra.
export function Joia({ cheia, rotulo, className = 'h-6 w-6' }: PropsPeca & { cheia: boolean }) {
  return (
    <Peca rotulo={rotulo} className={className}>
      {cheia ? (
        <>
          <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" className="fill-joia-600" />
          <path d="M9.5 7h5L17 9.5v5L14.5 17h-5L7 14.5v-5z" className="fill-joia-300" stroke="none" />
          <path d="M8 3l1.5 4M16 3l-1.5 4M21 8l-4 1.5M21 16l-4-1.5M16 21l-1.5-4M8 21l1.5-4M3 16l4-1.5M3 8l4 1.5" className="stroke-joia-300" strokeWidth={1} />
          <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" />
        </>
      ) : (
        <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z" strokeDasharray="3 2.6" />
      )}
    </Peca>
  )
}

// Salvaguarda contra a morte. Acesa: chama. Apagada: só o cabo e um fio de fumaça.
export function Tocha({ acesa, rotulo, className = 'h-7 w-7' }: PropsPeca & { acesa: boolean }) {
  return (
    <Peca rotulo={rotulo} className={className}>
      {acesa ? (
        <>
          <path d="M12 1.5c.6 2.6 4.5 4.3 4.5 7.7 0 2-1.5 3.8-4.5 3.8s-4.5-1.8-4.5-3.8c0-1.5 .8-2.5 1.6-3.4 .3 1 .8 1.5 1.4 1.7C10.2 5.3 10.7 3.2 12 1.5z" className="fill-chama-600" />
          <path d="M12 7.5c.3 1.1 1.7 1.7 1.7 3.1 0 .9-.7 1.5-1.7 1.5s-1.7-.6-1.7-1.5c0-1.4 1.4-2 1.7-3.1z" className="fill-chama-400" stroke="none" />
        </>
      ) : (
        <path d="M12 10.5c-1.8-1.4 1.6-2.5 0-4.2" strokeWidth={1.2} />
      )}
      <path d="M8 13h8l-1 3.5H9z" fill={acesa ? 'none' : 'currentColor'} />
      <path d="M10.5 16.5 11.2 22.5h1.6l.7-6" />
    </Peca>
  )
}

// Mapa vazio e enfeite da capa. A ponta do norte leva uma flor simples, para não ser uma estrela qualquer.
export function RosaDosVentos({ rotulo, className = 'h-16 w-16' }: PropsPeca) {
  return (
    <Peca rotulo={rotulo} className={className} viewBox="0 0 64 64">
      <circle cx="32" cy="34" r="17" strokeWidth={1} />
      <circle cx="32" cy="34" r="20" strokeWidth={1} strokeDasharray="1 3.19" />
      {/* Cada ponta tem metade cheia, como nas cartas náuticas. */}
      {[45, 135, 225, 315].map((g) => (
        <g key={g} transform={`rotate(${g} 32 34)`} strokeWidth={1}>
          <path d="M32 17l-3 14 3 3 3-3z" />
          <path d="M32 17v17l3-3z" fill="currentColor" />
        </g>
      ))}
      {[0, 90, 180, 270].map((g) => (
        <g key={g} transform={`rotate(${g} 32 34)`} strokeWidth={1}>
          <path d="M32 8l-4 22 4 4 4-4z" />
          <path d="M32 8v26l4-4z" fill="currentColor" />
        </g>
      ))}
      <path d="M32 7V2M29 5.5c0-1.5 1-2.5 3-3.5 2 1 3 2 3 3.5" strokeWidth={1.2} />
    </Peca>
  )
}

// Lacre pequeno: estado sem espaço para a palavra (o Carimbo, neste tema, já é o lacre com texto).
export function Lacre({ rotulo, className = 'h-6 w-6' }: PropsPeca) {
  return (
    <Peca rotulo={rotulo} className={className}>
      <path d="M12.3 1.5c2.3-.2 3.5 1.3 5.2 2 1.8.8 3.5 1.6 4 3.7.4 1.6-.3 3-.2 4.7.1 2 1 3.6-.1 5.5-1 1.8-3 1.8-4.5 2.9-1.5 1.1-2.7 2.4-4.8 2.3-1.9-.1-2.9-1.5-4.5-2.3-1.7-.9-3.8-1-4.7-2.9-.8-1.7.2-3.2.2-5 0-1.9-1.2-3.5-.4-5.4.8-1.8 2.8-2 4.4-3 1.7-1 3.2-2.3 5.4-2.5z" className="fill-carimbo-800" stroke="none" />
      <circle cx="12" cy="12" r="7" className="stroke-carimbo-300" strokeWidth={1} />
      <path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2z" className="fill-carimbo-100" stroke="none" />
    </Peca>
  )
}

// Capa da mesa na lista: um livro de campanha em pano escuro, no lugar da pasta kraft e do mesmo tamanho dela.
export function Capa({ titulo, children, className = '' }: { titulo: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`textura-fibra relative min-h-50 rounded-l-[3px] rounded-r-[6px] bg-joia-900 pl-5 text-papel-100 shadow-[0_12px_24px_-14px_rgb(0_0_0/0.9)] ${className}`}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-3 rounded-l-[3px] border-r border-kraft-600/60 bg-arquivo-950/40" />
      <span aria-hidden="true" className="absolute inset-y-2 right-2 left-5 rounded-[3px] border border-kraft-600/60" />
      <div className="relative flex h-full min-h-50 flex-col justify-between gap-4 py-5 pr-5 pl-3">
        <p className="flex items-center justify-between gap-3 text-xs font-bold tracking-[0.1em] text-kraft-300 uppercase">
          {titulo}
          <RosaDosVentos className="-my-2 h-10 w-10 text-kraft-600" />
        </p>
        {children}
      </div>
    </div>
  )
}
