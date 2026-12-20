import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
} from 'recharts';
import {
  Boxes,
  Package,
  IndianRupee,
  TriangleAlert,
  PackageX,
} from 'lucide-react';
import { useAuth } from '../context/session.jsx';
import { useInsights } from '../hooks/data.js';
import { PageHead, date, Empty } from '../components/common.jsx';
import { formatCurrency } from '../utils/currency.js';
import { Results, Grid, Choose, Dates } from './InsightsCommon.jsx';
const series = [
  ['Receipts', 'receipts', '#4879e4'],
  ['Issues', 'issues', '#dd8b36'],
  ['Count gains', 'gains', '#259f87'],
  ['Count losses', 'losses', '#ac68ad'],
];
const tooltip = {
  contentStyle: {
    background: 'var(--card)',
    border: '1px solid var(--line)',
    color: 'var(--text)',
  },
  labelStyle: { color: 'var(--text)' },
  itemStyle: { color: 'var(--text)' },
};
function ChartCard({ title, children, rows, columns }) {
  return (
    <section className="card chart-card">
      <h2>{title}</h2>
      {children}
      <details>
        <summary>View chart data</summary>
        <Grid rows={rows} columns={columns} />
      </details>
    </section>
  );
}
export default function Dashboard() {
  const { canWrite } = useAuth();
  const [range, setRange] = useState('30'),
    [custom, customize] = useState({
      from: new Date().toISOString().slice(0, 10),
      to: new Date().toISOString().slice(0, 10),
    });
  const query = useInsights(
    'dashboard/stats',
    range === 'custom' ? custom : { range },
  );
  return (
    <>
      <PageHead
        section="Workspace"
        title="Dashboard"
        description="Current inventory across your catalog. The date range applies to movement history."
      >
        {canWrite && (
          <Link className="link" to="/stock/in">
            Receive stock ↗
          </Link>
        )}
      </PageHead>
      <div className="toolbar date-toolbar">
        <Choose
          label="Movement period"
          value={range}
          onChange={setRange}
          options={[
            ['7', 'Last 7 days'],
            ['30', 'Last 30 days'],
            ['90', 'Last 90 days'],
            ['custom', 'Custom dates'],
          ]}
        />
        {range === 'custom' && (
          <Dates
            filters={custom}
            change={(patch) => customize({ ...custom, ...patch })}
          />
        )}
      </div>
      <Results query={query}>
        {({ data: { current: c, distribution, trend, recent } }) => {
          const health = [
            { name: 'Healthy', products: c.healthy, fill: '#249781' },
            { name: 'Low stock', products: c.low, fill: '#e3a246' },
            { name: 'Out of stock', products: c.unavailable, fill: '#cb656c' },
          ];
          return (
            <>
              <div className="metric-grid">
                {[
                  ['Active products', c.products, Boxes],
                  ['Units on hand', c.units, Package],
                  [
                    'Inventory valuation',
                    formatCurrency(c.valuation),
                    IndianRupee,
                  ],
                  ['Low stock', c.low, TriangleAlert, 'low'],
                  ['Out of stock', c.unavailable, PackageX, 'out'],
                ].map(([label, value, Icon, status]) => (
                  <div key={label} className="card metric">
                    <Icon size={18} />
                    <small>{label}</small>
                    <strong>{value}</strong>
                    {status && (
                      <Link to={'/products?stockStatus=' + status}>
                        Review products ↗
                      </Link>
                    )}
                  </div>
                ))}
              </div>
              <div className="history-filter">
                <h2>Movement history</h2>
              </div>
              <ChartCard
                title="Daily stock activity"
                rows={trend}
                columns={[['UTC day', 'day'], ...series]}
              >
                {trend.some((r) => series.some(([, k]) => r[k])) ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={trend}>
                      <CartesianGrid vertical={false} stroke="var(--line)" />
                      <XAxis
                        dataKey="day"
                        tickFormatter={(v) => v.slice(5)}
                        minTickGap={26}
                      />
                      <YAxis width={45} />
                      <Tooltip {...tooltip} />
                      {series.map(([name, key, fill]) => (
                        <Bar
                          key={key}
                          name={name}
                          dataKey={key}
                          fill={fill}
                          stackId="volume"
                          isAnimationActive={false}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty label="No movements in this date range" />
                )}
                <div className="chart-key">
                  {series.map(([name, , fill]) => (
                    <span key={name}>
                      <i style={{ background: fill }} />
                      {name}
                    </span>
                  ))}
                </div>
              </ChartCard>
              <div className="chart-pair">
                <ChartCard
                  title="Inventory health"
                  rows={health}
                  columns={[
                    ['Stock status', 'name'],
                    ['Products', 'products'],
                  ]}
                >
                  {c.products ? (
                    <ResponsiveContainer width="100%" height={180}>
                      <PieChart>
                        <Pie
                          data={health}
                          dataKey="products"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={75}
                          isAnimationActive={false}
                        />
                        <Tooltip {...tooltip} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <Empty />
                  )}
                  <div className="chart-key">
                    {health.map((h) => (
                      <span key={h.name}>
                        <i style={{ background: h.fill }} />
                        {h.name} · {h.products}
                      </span>
                    ))}
                  </div>
                </ChartCard>
                <ChartCard
                  title="Products by category"
                  rows={distribution}
                  columns={[
                    ['Category', 'name'],
                    ['Products', 'products'],
                  ]}
                >
                  {distribution.length ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart
                        layout="vertical"
                        data={distribution.slice(0, 8)}
                      >
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={100}
                          tick={{ fontSize: 11 }}
                        />
                        <Bar
                          dataKey="products"
                          fill="#4a80d7"
                          isAnimationActive={false}
                        />
                        <Tooltip {...tooltip} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Empty />
                  )}
                  <small>
                    {c.categories} active categories · {c.suppliers} active
                    suppliers · Chart shows up to eight categories
                  </small>
                </ChartCard>
              </div>
              <section className="card chart-card">
                <h2>Recent movements</h2>
                <Grid
                  rows={recent}
                  columns={[
                    [
                      'Product',
                      (r) => <Link to={'/movements/' + r.id}>{r.product}</Link>,
                    ],
                    ['Type', 'type'],
                    ['Change', 'delta'],
                    ['Balance', 'updatedQuantity'],
                    ['When', (r) => date(r.createdAt)],
                  ]}
                />
              </section>
            </>
          );
        }}
      </Results>
    </>
  );
}
