// Runs once in jest's main process, before any test and before the workers start.
// The test adapter of the offline copy runs on node:sqlite, which prints an ExperimentalWarning
// on Node 22 (design D1 of offline-cache). It is silenced in tests only: in the main process
// (where a run in band executes), only SQLite's, by a filter on process.emitWarning; in the
// workers, which inherit NODE_OPTIONS, --disable-warning=ExperimentalWarning silences every
// ExperimentalWarning, not only SQLite's (Node offers no finer flag).
module.exports = function silenceSqliteWarning() {
  const flag = '--disable-warning=ExperimentalWarning';
  const options = process.env.NODE_OPTIONS ?? '';
  if (!options.includes(flag)) {
    process.env.NODE_OPTIONS = `${options} ${flag}`.trim();
  }
  const emitWarning = process.emitWarning;
  process.emitWarning = function emitWarningExceptSqlite(warning, ...rest) {
    const type = typeof rest[0] === 'string' ? rest[0] : rest[0]?.type;
    const message = typeof warning === 'string' ? warning : warning?.message;
    if (type === 'ExperimentalWarning' && /^SQLite\b/.test(message ?? '')) {
      return;
    }
    return emitWarning.call(process, warning, ...rest);
  };
};
