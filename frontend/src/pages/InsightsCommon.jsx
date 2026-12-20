import { Empty, Loading, Problem } from '../components/common.jsx';
export function Results({ query, children }) {
  if (query.isPending) return <Loading />;
  if (query.error) return <Problem error={query.error} retry={query.refetch} />;
  return children(query.data);
}
export function Grid({ columns, rows }) {
  if (!rows.length) return <Empty />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {columns.map(([title]) => (
              <th key={title}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id || row.day || i}>
              {columns.map(([title, key]) => (
                <td key={title}>
                  {typeof key === 'function' ? key(row) : row[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Choose({ label, value, onChange, options }) {
  return (
    <label className="insight-field">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Dates({ filters, change }) {
  return ['from', 'to'].map((k) => (
    <label className="insight-field" key={k}>
      {k === 'from' ? 'From (UTC)' : 'Through (UTC)'}
      <input
        type="date"
        value={filters[k] || ''}
        onChange={(e) => change({ [k]: e.target.value })}
      />
    </label>
  ));
}
