/**
 * Ícones próprios do Home Finance Family: traço arredondado sobre uma
 * "almofada" levemente torta, com um detalhe na cor de destaque.
 */
const GLIFOS: Record<string, string> = {
  casa: '<path d="M9 16.5l7-6.5 7 6.5V24H9z"/><path d="M14.3 24v-3.8h3.4V24"/><circle cx="16" cy="15.6" r="1.6" fill="A" stroke="none"/>',
  luz: '<path d="M16 7.5a5.3 5.3 0 0 0-3.2 9.5v2.8h6.4V17A5.3 5.3 0 0 0 16 7.5z"/><path d="M13.6 23.2h4.8"/><path d="M23 9.5l2-1.8M23.8 13.6h2.6" stroke="A"/>',
  agua: '<path d="M16 7c3.3 4 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 2.7-7 6-11z"/><path d="M12.6 19c1.2 1 2.3 1 3.4 0s2.3-1 3.4 0" stroke="A"/>',
  wifi: '<path d="M8.5 14.5a10.5 10.5 0 0 1 15 0M11.3 17.6a6.5 6.5 0 0 1 9.4 0"/><circle cx="16" cy="21.5" r="1.8" fill="A" stroke="none"/>',
  cel: '<rect x="11" y="7" width="10" height="18" rx="2.6"/><path d="M15 22h2"/><circle cx="21.6" cy="8.4" r="2.2" fill="A" stroke="none"/>',
  cartao: '<rect x="7" y="10" width="18" height="12.5" rx="2.6"/><path d="M7 14h18"/><rect x="10" y="17" width="4.5" height="2.8" rx=".8" fill="A" stroke="none"/>',
  carro: '<path d="M8 20.5v-3.2l2.6-5.3h10.8l2.6 5.3v3.2z"/><circle cx="12" cy="21.3" r="1.7"/><circle cx="20" cy="21.3" r="1.7"/><path d="M10.5 17h2.2" stroke="A"/>',
  escola: '<path d="M8 10c3-1.5 5.5-1.5 8 0v13c-2.5-1.5-5-1.5-8 0z"/><path d="M24 10c-3-1.5-5.5-1.5-8 0v13c2.5-1.5 5-1.5 8 0z"/><path d="M18.5 14h3" stroke="A"/>',
  painel: '<path d="M8.5 16l7.5-7 7.5 7v8.5h-15z"/><path d="M13 22v-2.5M16 22v-5M19 22v-3.5" stroke="A"/>',
  contas: '<path d="M10 7h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M13 12h6M13 15.5h6"/><path d="M13 19h3" stroke="A"/>',
  gastos: '<path d="M9 12.5h14l-1.2 12.5H10.2z"/><path d="M13 12.5v-1.2a3 3 0 0 1 6 0v1.2"/><circle cx="16" cy="18.5" r="1.7" fill="A" stroke="none"/>',
  comida: '<circle cx="18.5" cy="16.5" r="6"/><circle cx="18.5" cy="16.5" r="2.6" stroke="A"/><path d="M9.5 9v15M8 9v3.5a1.5 1.5 0 0 0 3 0V9"/>',
  farm: '<g transform="rotate(-35 16 16)"><rect x="8" y="12.5" width="16" height="7" rx="3.5"/><path d="M16 12.5v7" stroke="A"/></g>',
  lazer: '<path d="M8 11h16v3a2 2 0 0 0 0 4v3H8v-3a2 2 0 0 0 0-4z"/><path d="M14 11.5v9" stroke-dasharray="1.5 2"/><circle cx="19" cy="16" r="1.6" fill="A" stroke="none"/>',
  pet: '<ellipse cx="16" cy="19.5" rx="4.5" ry="3.8"/><circle cx="10.5" cy="14" r="1.8"/><circle cx="14" cy="10.5" r="1.8"/><circle cx="18" cy="10.5" r="1.8"/><circle cx="21.5" cy="14" r="1.8" fill="A" stroke="none"/>',
  familia: '<circle cx="11.5" cy="12" r="2.6"/><circle cx="20.5" cy="12" r="2.6"/><path d="M7 23.5a4.5 4.5 0 0 1 9 0M16 23.5a4.5 4.5 0 0 1 9 0"/><circle cx="16" cy="18.6" r="1.9" fill="A" stroke="none"/>',
  pago: '<circle cx="16" cy="16" r="7.5"/><path d="M12.6 16.2l2.4 2.4 4.4-4.8" stroke="A"/>',
  apagar: '<path d="M11 8h10M11 24h10M12 8c0 4.5 8 4.5 8 8s-8 3.5-8 8M20 8c0 4.5-8 4.5-8 8s8 3.5 8 8"/><path d="M14 21.5h4" stroke="A"/>',
  atraso: '<circle cx="16" cy="17" r="6.8"/><path d="M16 13.8v3.6l2.3 1.5"/><path d="M8.5 10.5l2.7-2.3M23.5 10.5l-2.7-2.3" stroke="A"/>',
  fixa: '<path d="M9.5 15a6.5 6.5 0 0 1 11.6-3.6M22.5 17a6.5 6.5 0 0 1-11.6 3.6"/><path d="M21.4 8.2v3.4H18M10.6 23.8v-3.4H14" stroke="A"/>',
  parcela: '<circle cx="16" cy="16" r="7.5"/><path d="M16 8.5V16l6.4 3.8" stroke="A"/>',
  pix: '<path d="M8.5 12.5h13l-3-3M23.5 19.5h-13l3 3"/><circle cx="23.2" cy="12.5" r="1.4" fill="A" stroke="none"/>',
  boleto: '<path d="M9 9.5v13M11.6 9.5v13M15.2 9.5v13M17.6 9.5v13M20.6 9.5v13M23 9.5v13"/><path d="M8 24.5h16" stroke="A"/>',
};

const BLOB = 'M7 3.5h17.5c4.2 0 6 2.8 6 7v11.5c0 4.5-3 6.5-7 6.5H8.5c-4.3 0-6.5-2.8-6.5-7V10.2C2 5.6 3.6 3.5 7 3.5z';

interface Props {
  nome: string;
  tamanho?: number;
  /** cor da "almofada"; omita para ícone sem fundo */
  fundo?: string;
  traco?: string;
  destaque?: string;
  className?: string;
}

export default function Icone({ nome, tamanho = 32, fundo, traco = 'var(--texto)', destaque = 'var(--destaque)', className }: Props) {
  const g = (GLIFOS[nome] ?? GLIFOS.contas).replace(/"A"/g, `"${destaque}"`);
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 32 32" aria-hidden className={className} style={{ flex: 'none' }}>
      {fundo && <path d={BLOB} fill={fundo} />}
      <g fill="none" stroke={traco} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"
        dangerouslySetInnerHTML={{ __html: g }} />
    </svg>
  );
}

/** Ícone do app (opção A aprovada): casa com a família e a moeda */
export function LogoApp({ tamanho = 56 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="15" fill="#7E9C8A" />
      <path d="M14 33L32 17l18 16" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 30v17h26V30" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="26" cy="35" r="3.2" fill="#fff" />
      <circle cx="38" cy="35" r="3.2" fill="#fff" />
      <circle cx="32" cy="41" r="4.5" fill="#D9925B" />
    </svg>
  );
}
