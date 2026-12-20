import { useState, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Info,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../context/session.jsx';
import { useFilters } from '../hooks/filters.js';
import { useList, useDetail, invalidate } from '../hooks/data.js';
import { stock } from '../api/stock.js';
import { onSessionReset } from '../api/client.js';
import {
  PageHead,
  Picker,
  Field,
  Badge,
  SearchBox,
  Loading,
  Empty,
  Problem,
  Pager,
  date,
  notify,
} from '../components/common.jsx';
import { Button } from '../components/ui/button.jsx';
import { Facts, Filter } from './Catalog.jsx';
const labels = {
    in: 'Receive stock',
    out: 'Issue stock',
    adjust: 'Adjust stock',
  },
  types = { IN: 'Receipt', OUT: 'Issue', ADJUSTMENT: 'Adjustment' };
function MovementBadge({ type }) {
  return (
    <Badge tone={type === 'IN' ? 'green' : type === 'OUT' ? 'amber' : 'blue'}>
      {types[type]}
    </Badge>
  );
}
const signed = (n) => (n > 0 ? '+' : '') + n;
export function MovementTable({ query }) {
  if (query.isPending) return <Loading />;
  if (query.error) return <Problem error={query.error} retry={query.refetch} />;
  if (!query.data.data.length) return <Empty label="No matching movements" />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {[
              'Movement',
              'Product',
              'Before',
              'Change',
              'After',
              'Reason',
              'Recorded by',
              'Time',
            ].map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {query.data.data.map((m) => (
            <tr key={m.id}>
              <td>
                <Link to={'/movements/' + m.id}>
                  <MovementBadge type={m.type} />
                </Link>
              </td>
              <td>
                <Link to={'/products/' + m.productId}>{m.product.name}</Link>
                <small>{m.product.sku}</small>
              </td>
              <td>{m.previousQuantity}</td>
              <td className={m.delta > 0 ? 'positive' : 'negative'}>
                {signed(m.delta)}
              </td>
              <td>{m.updatedQuantity}</td>
              <td>{m.reason}</td>
              <td>{m.actor.name}</td>
              <td>{date(m.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Movements() {
  const [filters, change] = useFilters(),
    query = useList('movements', filters),
    { canWrite } = useAuth();
  return (
    <>
      <PageHead
        section="OPERATIONS"
        title="Movement history"
        description="Trace every receipt, issue and physical count."
      >
        {canWrite && (
          <div className="actions">
            {Object.entries(labels).map(([k, v], i) => (
              <Button key={k} asChild variant={i ? 'outline' : 'default'}>
                <Link to={'/stock/' + k}>
                  {i === 0 && <Plus size={15} />}
                  {v}
                </Link>
              </Button>
            ))}
          </div>
        )}
      </PageHead>
      <section className="card">
        <div className="table-head">
          <h2>Stock ledger</h2>
        </div>
        <div className="toolbar">
          <SearchBox
            value={filters.q}
            onChange={(q) => change({ q })}
            placeholder="Search reason, name or SKU…"
          />
          <Picker
            kind="products"
            label="Product"
            status="all"
            all
            value={filters.productId}
            onChange={(productId) => change({ productId })}
          />
          <Filter
            label="Movement type"
            value={filters.type || ''}
            onChange={(type) => change({ type })}
            options={[['', 'All movement types'], ...Object.entries(types)]}
          />
          <Filter
            label="Movement order"
            value={
              (filters.sortBy || 'createdAt') +
              ':' +
              (filters.sortOrder || 'desc')
            }
            onChange={(v) => {
              const [sortBy, sortOrder] = v.split(':');
              change({ sortBy, sortOrder });
            }}
            options={[
              ['createdAt:desc', 'Newest first'],
              ['createdAt:asc', 'Oldest first'],
              ['delta:desc', 'Largest change'],
              ['updatedQuantity:desc', 'Largest ending balance'],
            ]}
          />
        </div>
        <details className="filters-extra">
          <summary>Date and actor filters</summary>
          <div className="toolbar">
            {['from', 'to'].map((k) => (
              <Field
                key={k}
                label={
                  k === 'from' ? 'From (UTC, inclusive)' : 'To (UTC, exclusive)'
                }
              >
                <input
                  type="date"
                  value={filters[k]?.slice(0, 10) || ''}
                  onChange={(e) =>
                    change({
                      [k]: e.target.value ? e.target.value + 'T00:00:00Z' : '',
                    })
                  }
                />
              </Field>
            ))}
            <SearchBox
              value={filters.actorId}
              onChange={(actorId) => change({ actorId })}
              placeholder="Filter by actor UUID…"
            />
          </div>
        </details>
        <MovementTable query={query} />
        <Pager meta={query.data?.meta} change={change} />
      </section>
    </>
  );
}
export function MovementDetail() {
  const { id } = useParams(),
    q = useDetail('movements', id);
  if (q.isPending) return <Loading />;
  if (q.error) return <Problem error={q.error} />;
  const m = q.data;
  return (
    <>
      <PageHead
        section="MOVEMENT HISTORY"
        title={types[m.type]}
        description={date(m.createdAt)}
      />
      <section className="card padded">
        <MovementBadge type={m.type} />
        <Facts
          items={[
            ['ID', m.id],
            [
              'Product',
              <Link to={'/products/' + m.productId}>{m.product.name}</Link>,
            ],
            ['SKU', m.product.sku],
            ['Reason', m.reason],
            ['Previous quantity', m.previousQuantity],
            ['Change', signed(m.delta)],
            ['Resulting balance', m.updatedQuantity],
            ['Recorded by', m.actor.name],
            ['Actor ID', m.actorId],
          ]}
        />
      </section>
    </>
  );
}
export function StockPage({ type }) {
  const [params, set] = useSearchParams(),
    id = params.get('productId') || '',
    q = useDetail('products', id);
  return (
    <>
      <PageHead
        section="STOCK OPERATIONS"
        title={labels[type]}
        description={
          type === 'adjust'
            ? 'Reconcile the recorded balance with a physical count.'
            : type === 'in'
              ? 'Record an incoming delivery.'
              : 'Record units leaving the inventory.'
        }
      />
      <section className="card padded stock-form">
        <h2>Movement details</h2>
        <div className="field">
          <span>Product</span>
          <Picker
            kind="products"
            label="Choose product"
            value={id}
            initial={q.data}
            onChange={(productId) => set({ productId })}
          />
        </div>
        {id &&
          (q.isPending ? (
            <Loading />
          ) : q.error ? (
            <Problem error={q.error} />
          ) : (
            <StockForm
              key={id + type}
              type={type}
              product={q.data}
              refresh={q.refetch}
            />
          ))}
      </section>
    </>
  );
}
const pendingStock = new Map();
onSessionReset(() => pendingStock.clear());
/** Retain the immutable request until the server confirms an outcome or rejects the input. */
export function StockForm({ type, product, refresh }) {
  const session = useAuth();
  const operation = [session.user?.id, product.id, type].join('/');
  const saved = pendingStock.get(operation);
  const [base, setBase] = useState(
      saved?.body.expectedQuantity ?? product.quantity,
    ),
    [uncertain, setUncertain] = useState(!!saved),
    [review, setReview] = useState(false),
    [error, setError] = useState(null),
    [receipt, setReceipt] = useState(null);
  const intent = useRef(saved ?? null),
    sending = useRef(false);
  const adjusting = type === 'adjust';
  const schema = z.object({
    amount: z
      .string()
      .regex(/^\d+$/, 'Enter a whole number.')
      .transform(Number)
      .pipe(
        z
          .int()
          .min(adjusting ? 0 : 1)
          .max(2147483647),
      ),
    reason: z
      .string()
      .trim()
      .min(3, 'Enter a reason of at least three characters.')
      .max(500),
  });
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: saved
        ? String(saved.body.quantity ?? saved.body.targetQuantity)
        : '',
      reason: saved?.body.reason ?? '',
    },
  });
  const mutation = useMutation({ mutationFn: stock.submit, retry: false });
  const value = watch('amount'),
    amount = Number(value),
    next = adjusting ? amount : base + (type === 'in' ? amount : -amount);
  async function send(v) {
    if (sending.current || review) return;
    sending.current = true;
    setError(null);
    setReceipt(null);
    if (!intent.current) {
      const body = Object.freeze({
        productId: product.id,
        ...(adjusting
          ? { targetQuantity: v.amount, expectedQuantity: base }
          : { quantity: v.amount }),
        reason: v.reason,
      });
      intent.current = Object.freeze({ type, key: crypto.randomUUID(), body });
      pendingStock.set(operation, intent.current);
    }
    try {
      const result = await mutation.mutateAsync(intent.current);
      pendingStock.delete(operation);
      intent.current = null;
      setUncertain(false);
      setReceipt(result.data);
      setBase(result.data.quantity);
      reset({ amount: '', reason: '' });
      notify('Movement recorded');
      await invalidate();
      const latest = await refresh();
      if (latest.data) setBase(latest.data.quantity);
    } catch (e) {
      setError(e);
      if (!e.status || e.status >= 500) {
        setUncertain(true);
      } else {
        pendingStock.delete(operation);
        intent.current = null;
        setUncertain(false);
        if (e.status === 409) {
          setReview(true);
          await invalidate();
          await refresh();
        }
      }
    } finally {
      sending.current = false;
    }
  }
  async function accept() {
    const latest = await refresh();
    if (latest.error) {
      setError(latest.error);
      return;
    }
    setBase(latest.data.quantity);
    setReview(false);
    setError(null);
    reset();
  }
  return (
    <>
      <div className="balance">
        <span className="symbol">
          <Package />
        </span>
        <div>
          <small>Available stock</small>
          <strong>{base} units</strong>
        </div>
        <code>{product.sku}</code>
      </div>
      <form onSubmit={handleSubmit(send)} noValidate>
        <fieldset
          disabled={
            mutation.isPending || uncertain || review || product.archivedAt
          }
        >
          <Field
            label={adjusting ? 'Physically counted quantity' : 'Quantity'}
            error={errors.amount}
          >
            {(a) => (
              <input
                {...a}
                {...register('amount')}
                inputMode="numeric"
                placeholder="0"
              />
            )}
          </Field>
          <Field label="Movement reason" error={errors.reason}>
            {(a) => (
              <textarea
                {...a}
                {...register('reason')}
                rows={3}
                placeholder="Describe this movement"
              />
            )}
          </Field>
        </fieldset>
        {value && Number.isFinite(amount) && (
          <div className="estimate">
            {adjusting ? 'Count difference' : 'Estimated resulting balance'}
            <strong>{adjusting ? signed(amount - base) : next} units</strong>
          </div>
        )}
        <p className="hint">
          <Info size={16} />
          Availability can change before submission. The server checks the
          latest balance.
        </p>
        {error && <Problem error={error} />}
        {uncertain ? (
          <div role="alert" className="warning">
            Outcome uncertain. Keep this page open. Retry sends the original
            request and key. Check history before creating another movement.
            <Button
              type="button"
              disabled={mutation.isPending}
              onClick={() => send()}
            >
              Retry original request
            </Button>
          </div>
        ) : review ? (
          <div className="warning">
            Review the updated product before entering another movement.
            <Button type="button" variant="outline" onClick={accept}>
              <RefreshCw size={15} />
              Review latest balance
            </Button>
          </div>
        ) : (
          <Button disabled={mutation.isPending || !!product.archivedAt}>
            {mutation.isPending ? 'Submitting…' : labels[type]}
            {type === 'out' ? (
              <ArrowUpRight size={16} />
            ) : (
              <ArrowDownLeft size={16} />
            )}
          </Button>
        )}
        {receipt && (
          <div className="success" role="status">
            Confirmed balance: {receipt.quantity} units.{' '}
            <Link to={'/movements/' + receipt.movement.id}>View movement</Link>
          </div>
        )}
      </form>
    </>
  );
}
