import { useSearchParams } from 'react-router';

/** Filters live in the address, so Back works and a filtered page can be bookmarked. */
export function useFilters<Name extends string>(names: readonly Name[]) {
  const [parameters, setParameters] = useSearchParams();
  const filters = Object.fromEntries(
    names.map((name) => [name, parameters.get(name) ?? undefined]),
  ) as Record<Name, string | undefined>;

  function setFilters(changes: Partial<Record<Name, string | undefined>>): void {
    setParameters(
      () => {
        // The address itself, because the last change may not have been rendered yet.
        const next = new URLSearchParams(window.location.search);
        for (const [name, value] of Object.entries<string | undefined>(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  return {
    filters,
    setFilters,
    clearFilters: () =>
      setFilters(
        Object.fromEntries(names.map((name) => [name, undefined])) as Partial<
          Record<Name, string | undefined>
        >,
      ),
    isFiltered: names.some((name) => filters[name]),
  };
}
