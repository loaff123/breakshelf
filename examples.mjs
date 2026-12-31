// Synthetic gap around crossover, not field measurements.
export const sparse = {
  speeds:[500,1000,2500], h1:[3,13], h2:[1,23], margin:1,
  picks:[[5,9,11],[10,19,21],[15,29,31],[20,39,41],
    [40,62,66],[60,70,74],[80,78,82]]
}
export const conflict = {...sparse,picks:sparse.picks.map(p=>p[0]===60?[60,54,56]:p)}

// Selected first-arrival times, SERC Lab 6, p. 3. Assumptions in REPORT.md.
export const lab = {
  speeds:[700,2016,6100], h1:[5,20], h2:[10,50], margin:1,
  picks:[[10,14.3],[30,42.9],[35,48.5],[55,58.4],[90,75.8],[95,77.5],[110,80],[120,81.6]]
    .map(([x,t])=>[x, +(t-.15).toFixed(2), +(t+.15).toFixed(2)])
}

// Every model has a window. No single offset works for every model.
export const split = {
  speeds:[500,1000,2500], h1:[1,9.5], h2:[10,14], margin:1,
  picks:[[1,1.9,2.1],[100,62,104]]
}
