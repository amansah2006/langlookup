import { computeWordDiff } from '../utils/languageLogic';

interface DiffViewProps {
  original: string;
  corrected: string;
  className?: string;
  showLegend?: boolean;
}

export function DiffView({ original, corrected, className = '', showLegend = false }: DiffViewProps) {
  const tokens = computeWordDiff(original, corrected);

  return (
    <div className={className}>
      <p className="text-sm leading-relaxed break-words">
        {tokens.map((token, idx) => {
          const key = `${token.type}-${idx}`;
          if (token.type === 'remove') {
            return (
              <del
                key={key}
                className="mr-1 inline rounded bg-rose-100/90 px-1 py-0.5 text-rose-700 line-through decoration-rose-500 decoration-2 dark:bg-rose-950/60 dark:text-rose-300"
              >
                {token.value}
              </del>
            );
          }
          if (token.type === 'add') {
            return (
              <ins
                key={key}
                className="mr-1 inline rounded bg-emerald-100/90 px-1 py-0.5 font-bold text-emerald-800 no-underline dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                {token.value}
              </ins>
            );
          }
          return (
            <span key={key} className="mr-1 text-slate-700 dark:text-slate-200">
              {token.value}
            </span>
          );
        })}
      </p>
      {showLegend && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <del className="rounded bg-rose-100 px-1 text-rose-700 line-through decoration-rose-500 dark:bg-rose-950/60 dark:text-rose-300">
              removed
            </del>
            <span>mistake</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <ins className="rounded bg-emerald-100 px-1 font-bold text-emerald-800 no-underline dark:bg-emerald-950/60 dark:text-emerald-300">
              added
            </ins>
            <span>correction</span>
          </span>
        </div>
      )}
    </div>
  );
}
