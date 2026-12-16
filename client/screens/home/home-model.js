export function orderedCases(cases, query = '', sort = 'recent') {
  const normalizedQuery = query.trim().toLowerCase();
  return cases
    .filter(item => item.name.toLowerCase().includes(normalizedQuery))
    .slice()
    .sort((a, b) => sort === 'name'
      ? a.name.localeCompare(b.name)
      : (b.lastOpened || 0) - (a.lastOpened || 0) || a.name.localeCompare(b.name));
}
