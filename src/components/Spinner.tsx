import { Loader2 } from 'lucide-react';

export default function Spinner({ full, label }: { full?: boolean; label?: string }) {
  const inner = (
    <div className="flex items-center gap-2 text-ink-soft">
      <Loader2 className="h-5 w-5 animate-spin" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
  return full ? <div className="flex min-h-[60vh] items-center justify-center">{inner}</div> : inner;
}
