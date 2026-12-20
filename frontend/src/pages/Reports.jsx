import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useInsights } from '../hooks/data.js';
import { useFilters } from '../hooks/filters.js';
import { downloadReport } from '../api/insights.js';
import { formatCurrency } from '../utils/currency.js';
import {
  PageHead,
  SearchBox,
  Pager,
  Problem,
  date,
  Picker,
} from '../components/common.jsx';
import { Button } from '../components/ui/button.jsx';
import { Results, Grid, Choose, Dates } from './InsightsCommon.jsx';
const kinds = [
  ['valuation', 'Inventory valuation'],
  ['low-stock', 'Low stock'],
  ['out-of-stock', 'Out of stock'],
  ['movements', 'Stock movements'],
];
export default function Reports() {
  const [all, change] = useFilters(),
    [, set] = useSearchParams();
  const { kind = 'valuation', ...filters } = all;
  const movement = kind === 'movements',
    valuation = kind === 'valuation';
  const query = useInsights('reports/' + kind, filters);
  const [busy, work] = useState(false),
    [error, fail] = useState(null);
  async function download() {
    work(true);
    fail(null);
    try {
      await downloadReport(kind, filters);
    } catch (e) {
      fail(e);
    } finally {
      work(false);
    }
  }
  const columns = movement
    ? [
        ['Product', (r) => <Link to={'/movements/' + r.id}>{r.product}</Link>],
        ['SKU', 'sku'],
        ['Type', 'type'],
        ['Previous', 'previousQuantity'],
        ['Change', 'delta'],
        ['Result', 'updatedQuantity'],
        ['Reason', 'reason'],
        ['Actor', 'actor'],
        ['When', (r) => date(r.createdAt)],
      ]
    : [
        ['Product', (r) => <Link to={'/products/' + r.id}>{r.name}</Link>],
        ['SKU', 'sku'],
        ['Category', 'category'],
        ['Supplier', 'supplier'],
        ['On hand', 'quantity'],
        ...(valuation
          ? [
              ['Unit cost', (r) => formatCurrency(r.unitCost)],
              ['Stock value', (r) => formatCurrency(r.value)],
            ]
          : [['Reorder level', 'reorderLevel']]),
      ];
  return (
    <>
      <PageHead
        section="Inventory"
        title="Reports"
        description="Filter inventory and ledger records, then download the matching rows."
      >
        <Button disabled={busy || !query.isSuccess} onClick={download}>
          {busy ? 'Exporting…' : 'Download CSV'}
        </Button>
      </PageHead>
      <section className="card">
        <div className="toolbar">
          <Choose
            label="Report"
            value={kind}
            onChange={(v) => {
              set({ kind: v });
              fail(null);
            }}
            options={kinds}
          />
          <SearchBox
            placeholder="Search report"
            value={filters.q}
            onChange={(q) => change({ q })}
          />
          {movement ? (
            <>
              <Dates filters={filters} change={change} />
              <Choose
                label="Movement type"
                value={filters.type || ''}
                onChange={(type) => change({ type })}
                options={[
                  ['', 'All types'],
                  ...['IN', 'OUT', 'ADJUSTMENT'].map((x) => [x, x]),
                ]}
              />
            </>
          ) : (
            ['category', 'supplier'].map((k) => (
              <Picker
                key={k}
                kind={k === 'category' ? 'categories' : 'suppliers'}
                label={k === 'category' ? 'Category' : 'Supplier'}
                value={filters[k + 'Id']}
                all
                onChange={(v) => change({ [k + 'Id']: v })}
              />
            ))
          )}
          <Choose
            label="Sort by"
            value={filters.sortBy || (movement ? 'createdAt' : 'name')}
            options={
              movement
                ? [
                    ['createdAt', 'Timestamp'],
                    ['delta', 'Change'],
                  ]
                : [
                    ['name', 'Product'],
                    ['sku', 'SKU'],
                    ['quantity', 'Quantity'],
                    ['value', 'Stock value'],
                  ]
            }
            onChange={(sortBy) => change({ sortBy })}
          />
          <Choose
            label="Direction"
            value={filters.sortOrder || (movement ? 'desc' : 'asc')}
            options={[
              ['asc', 'Ascending'],
              ['desc', 'Descending'],
            ]}
            onChange={(sortOrder) => change({ sortOrder })}
          />
        </div>
        {error && <Problem error={error} />}
        <Results query={query}>
          {({ data, meta, summary }) => (
            <>
              <p className="report-total">
                {summary.total} matching records{' '}
                {valuation && (
                  <>
                    {' '}
                    · Total inventory value{' '}
                    <strong>{formatCurrency(summary.valuation)}</strong>
                  </>
                )}
              </p>
              <Grid columns={columns} rows={data} />
              <Pager meta={meta} change={change} />
            </>
          )}
        </Results>
      </section>
    </>
  );
}
