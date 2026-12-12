/** Ex-libris monogram: an open book under a four-point star inside a gold ring. */
export default function Emblem({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#1e4d3b" />
      <circle cx="24" cy="24" r="19.5" fill="none" stroke="#b6813a" strokeWidth="0.8" opacity=".8" />
      <circle cx="24" cy="24" r="17.8" fill="none" stroke="#b6813a" strokeWidth="0.4" strokeDasharray="1 2.2" opacity=".7" />
      <path d="M11.5 18.5c4.6-2.2 9-2.2 12.5.9v15c-3.5-3-7.9-3-12.5-.9z" fill="#f6f1e7" />
      <path d="M36.5 18.5c-4.6-2.2-9-2.2-12.5.9v15c3.5-3 7.9-3 12.5-.9z" fill="#e6dcc6" />
      <path d="M24 9.5l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1z" fill="#d9a656" />
    </svg>
  );
}
