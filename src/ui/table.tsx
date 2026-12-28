// A table that turns into cards on a phone, so nothing scrolls sideways.
import type { ReactNode } from 'react';
export const Table = ({ head, rows, name, mark }: { head: readonly string[]; rows: readonly (readonly ReactNode[])[]; name: string; mark?: boolean }) => (
  <table className={mark ? 'table marked' : 'table'} aria-label={name}>
    <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j} data-head={head[j]} data-no={c === 'No' || undefined}>{c}</td> : <th key={j} scope="row">{c}</th>))}</tr>)}</tbody>
  </table>
);
