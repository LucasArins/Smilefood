export function Sorriso({ tamanho = 36, cor = '#24190F', fundo = '#FFC531' }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill={fundo} />
      <circle cx="22" cy="25" r="4.5" fill={cor} />
      <circle cx="42" cy="25" r="4.5" fill={cor} />
      <path d="M15 36c4 10 30 10 34 0" stroke={cor} strokeWidth="6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ tamanho = 34, claro = false }) {
  return (
    <span className={`logo ${claro ? 'logo-claro' : ''}`}>
      <Sorriso tamanho={tamanho} />
      <span className="logo-texto">SmileFood</span>
    </span>
  );
}
