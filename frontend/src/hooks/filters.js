import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
export function useFilters() {
  const [params, set] = useSearchParams();
  const change = useCallback(
    (patch) =>
      set(
        (old) => {
          const next = new URLSearchParams(old);
          if (!Object.hasOwn(patch, 'page')) next.delete('page');
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, String(v));
            else next.delete(k);
          }
          return next;
        },
        { replace: true },
      ),
    [set],
  );
  return [Object.fromEntries(params), change];
}
