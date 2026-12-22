import type { ReactNode } from 'react'

export type NomeIcone =
  | 'mesa' | 'mapa' | 'fichas' | 'biblioteca' | 'notas' | 'npcs'
  | 'sair' | 'voltar' | 'copiar' | 'microfoneDesligado'
  | 'cursor' | 'mover' | 'zoomMais' | 'zoomMenos' | 'telaCheia'
  | 'mais' | 'menos' | 'dados'
  | 'camera' | 'cameraDesligada' | 'microfone' | 'lixeira' | 'ajustar'
  | 'chat' | 'recolher' | 'membros' | 'certo' | 'errado' | 'estrela' | 'estrelaCheia' | 'montaria'
  | 'divisaoPadrao' | 'divisaoCameras' | 'divisaoFicha' | 'divisaoSemBarras'

const caminhos: Record<NomeIcone, ReactNode> = {
  mesa: (<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>),
  mapa: (<><path d="M9 3 3 5v16l6-2 6 2 6-2V3l-6 2-6-2z" /><path d="M9 3v16M15 5v16" /></>),
  fichas: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>),
  biblioteca: (<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>),
  notas: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>),
  npcs: (<><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M16 3.5a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3" /></>),
  sair: (<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>),
  voltar: <path d="M19 12H5M12 19l-7-7 7-7" />,
  copiar: (<><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>),
  microfoneDesligado: (<><path d="M2 2l20 20" /><path d="M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.7-1.3" /><path d="M19 11a7 7 0 0 1-1.2 3.9M5 11a7 7 0 0 0 11.3 5.5M12 18v4" /></>),
  cursor: <path d="M4 3l7 17 2.5-7.5L21 10z" />,
  mover: (<><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3" /><path d="M2 12h20M12 2v20" /></>),
  zoomMais: (<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M11 8v6M8 11h6" /></>),
  zoomMenos: (<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></>),
  telaCheia: <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />,
  mais: <path d="M12 5v14M5 12h14" />,
  menos: <path d="M5 12h14" />,
  dados: (<><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1" /><circle cx="15.5" cy="15.5" r="1" /><circle cx="12" cy="12" r="1" /></>),
  camera: (<><path d="m16 13 5 3V8l-5 3" /><rect x="2" y="6" width="14" height="12" rx="2" /></>),
  cameraDesligada: (<><path d="M2 2l20 20" /><path d="M16 16v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2M10 5h4a2 2 0 0 1 2 2v3.3l5-3.3v10" /></>),
  microfone: (<><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10a7 7 0 0 1-14 0M12 17v5" /></>),
  lixeira: (<><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></>),
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  recolher: <path d="m9 18 6-6-6-6" />,
  // Crachá: os membros da mesa (diferente das duas silhuetas dos NPCs).
  membros: (<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2.5" /><path d="M5.5 17a3.5 3.5 0 0 1 7 0M15 10h3M15 14h3" /></>),
  ajustar: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 12h8M12 8v8" /></>),
  certo: <path d="M20 6 9 17l-5-5" />,
  errado: <path d="M18 6 6 18M6 6l12 12" />,
  estrela: <path d="M12 2.5l2.9 5.9 6.6 1-4.75 4.6 1.1 6.5L12 17.4l-5.85 3.1 1.1-6.5L2.5 9.4l6.6-1z" />,
  estrelaCheia: <path d="M12 2.5l2.9 5.9 6.6 1-4.75 4.6 1.1 6.5L12 17.4l-5.85 3.1 1.1-6.5L2.5 9.4l6.6-1z" fill="currentColor" />,
  // Plantas da mesa: mapa em cima, câmeras embaixo, painel à direita.
  divisaoPadrao: (<><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M16 4v16M2 16h14" /></>),
  divisaoCameras: (<><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M16 4v16M2 9h14M9 9v11" /></>),
  divisaoFicha: (<><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M10 4v16M2 16h8M14 9h4M14 13h4" /></>),
  divisaoSemBarras: (<><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M2 16h20" /></>),
  // Ferradura: as montarias da mesa.
  montaria: (<><path d="M6 4v8a6 6 0 0 0 12 0V4" /><path d="M4 4h4M16 4h4M9 8v1M15 8v1M9.5 13v1M14.5 13v1" /></>),
}

export function Icone({ nome, className = 'h-5 w-5' }: { nome: NomeIcone; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {caminhos[nome]}
    </svg>
  )
}
