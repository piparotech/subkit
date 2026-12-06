export function itemEnvironmentsMatch(
  includeAllEnvironmentSources: boolean | undefined,
  items: ReadonlyArray<{ environment?: 'sandbox' | 'production' | null }>,
): boolean {
  return items.every(
    (item) => (item.environment !== undefined) === (includeAllEnvironmentSources === true),
  )
}
