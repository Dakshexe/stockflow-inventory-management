import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  Pencil,
  Archive,
  ArrowUpRight,
  Package,
  Boxes,
  Tags,
  Truck,
} from 'lucide-react';
import { services, useDetail, useList, invalidate } from '../hooks/data.js';
import { useFilters } from '../hooks/filters.js';
import { useAuth } from '../context/session.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  PageHead,
  Modal,
  Field,
  Picker,
  SearchBox,
  StockBadge,
  Badge,
  Pager,
  Empty,
  Loading,
  Problem,
  date,
  notify,
} from '../components/common.jsx';
import { formatCurrency } from '../utils/currency.js';
import { MovementTable } from './Movements.jsx';
const names = {
    products: 'product',
    categories: 'category',
    suppliers: 'supplier',
  },
  titles = {
    products: 'Products',
    categories: 'Categories',
    suppliers: 'Suppliers',
  };
const labels = {
  name: 'Name',
  sku: 'SKU',
  description: 'Description',
  categoryId: 'Category',
  supplierId: 'Supplier',
  costPrice: 'Cost price (₹)',
  sellingPrice: 'Selling price (₹)',
  reorderLevel: 'Reorder level',
  email: 'Email address',
  phone: 'Phone',
  address: 'Address',
  contactPerson: 'Contact person',
};
const t = (n) => z.string().trim().min(1, 'Required').max(n),
  money = z
    .string()
    .regex(
      /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/,
      'Enter a non-negative amount with up to two decimal places.',
    );
const fields = {
  products: {
    name: t(160),
    sku: t(64)
      .toUpperCase()
      .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/),
    description: t(2000),
    categoryId: z.uuid('Select a category'),
    supplierId: z.uuid('Select a supplier'),
    costPrice: money,
    sellingPrice: money,
    reorderLevel: z
      .string()
      .regex(/^\d+$/, 'Enter a whole number')
      .transform(Number)
      .pipe(z.int().max(2147483647)),
  },
  categories: { name: t(160), description: t(2000) },
  suppliers: {
    name: t(160),
    email: z.email(),
    phone: t(30)
      .regex(/^\+?[\d ()-]{7,30}$/)
      .refine(
        (v) => v.replace(/\D/g, '').length >= 7,
        'Enter a valid phone number',
      ),
    contactPerson: t(160),
    address: t(500),
  },
};
export function Editor({ kind, row, close }) {
  const shape = fields[kind],
    defs = Object.fromEntries(
      Object.keys(shape).map((k) => [k, String(row?.[k] ?? '')]),
    );
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({ resolver: zodResolver(z.object(shape)), defaultValues: defs });
  const mutation = useMutation({
    mutationFn: (body) => services[kind].save(row?.id, body),
    onSuccess: async () => {
      await invalidate();
      notify(row ? 'Changes saved' : 'Record created');
      close();
    },
  });
  const title = (row ? 'Edit ' : 'New ') + names[kind];
  return (
    <Modal title={title} close={close}>
      <form
        noValidate
        onSubmit={handleSubmit((v) =>
          mutation.mutate(
            row
              ? Object.fromEntries(
                  Object.entries(v).filter(([key]) => dirtyFields[key]),
                )
              : v,
          ),
        )}
      >
        <div className="form-grid">
          {Object.keys(shape).map((key) =>
            key.endsWith('Id') ? (
              <div className="field" key={key}>
                <span>{labels[key]}</span>
                <Picker
                  kind={key === 'categoryId' ? 'categories' : 'suppliers'}
                  label={labels[key]}
                  value={watch(key)}
                  initial={key === 'categoryId' ? row?.category : row?.supplier}
                  onChange={(v) =>
                    setValue(key, v, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                />
                {errors[key] && (
                  <small role="alert">{errors[key].message}</small>
                )}
              </div>
            ) : (
              <Field key={key} label={labels[key]} error={errors[key]}>
                {(a) =>
                  key === 'description' || key === 'address' ? (
                    <textarea {...a} {...register(key)} rows={2} />
                  ) : (
                    <input {...a} {...register(key)} />
                  )
                }
              </Field>
            ),
          )}
        </div>
        {mutation.error && <Problem error={mutation.error} />}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={
              isSubmitting ||
              mutation.isPending ||
              (row && !Object.keys(dirtyFields).length)
            }
          >
            {row ? 'Save changes' : 'Create ' + names[kind]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function ArchiveDialog({ kind, row, close }) {
  const mutation = useMutation({
    mutationFn: () => services[kind].archive(row.id),
    onSuccess: async () => {
      await invalidate();
      notify('Record archived');
      close();
    },
  });
  return (
    <Modal title={'Archive ' + names[kind] + '?'} close={close}>
      <p>
        <strong>{row.name}</strong> will leave the active catalog. Its history
        stays available.
      </p>
      {mutation.error && <Problem error={mutation.error} />}
      <div className="modal-actions">
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          variant="danger"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          Confirm archive
        </Button>
      </div>
    </Modal>
  );
}
export function Filter({ label, value, onChange, options }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
export function Catalog({ kind }) {
  const [filters, change] = useFilters(),
    [dialog, set] = useState(null),
    { canWrite } = useAuth();
  const query = useList(kind, filters),
    meta = query.data?.meta,
    isProduct = kind === 'products',
    Icon = { products: Boxes, categories: Tags, suppliers: Truck }[kind];
  useEffect(() => {
    if (meta && meta.page > Math.max(1, meta.totalPages))
      change({ page: Math.max(1, meta.totalPages) });
  }, [meta, change]);
  const active = filters.status || 'active';
  return (
    <>
      <PageHead
        section="INVENTORY"
        title={titles[kind]}
        description={
          {
            products: 'Manage your product catalog, pricing and stock levels.',
            categories: 'Organize products into searchable groups.',
            suppliers: 'Manage supply partners and their contact details.',
          }[kind]
        }
      >
        {canWrite && (
          <Button onClick={() => set({ type: 'edit' })}>
            <Plus size={17} /> New {names[kind]}
          </Button>
        )}
      </PageHead>
      <section className="card">
        <div className="table-head">
          <span className="symbol small">
            <Icon size={19} />
          </span>
          <h2>{isProduct ? 'Product catalog' : titles[kind] + ' directory'}</h2>
          {meta && <span className="count">{meta.total}</span>}
        </div>
        <div className="tabs">
          {['active', 'archived', 'all'].map((item) => (
            <button
              key={item}
              className={active === item ? 'selected' : ''}
              onClick={() => change({ status: item })}
            >
              {item === 'all' ? 'All records' : item}
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchBox
            value={filters.q}
            onChange={(v) => change({ q: v })}
            placeholder={
              isProduct ? 'Search name or SKU…' : 'Search ' + kind + '…'
            }
          />
          {isProduct && (
            <>
              <Picker
                kind="categories"
                label="Category"
                value={filters.categoryId}
                all
                onChange={(v) => change({ categoryId: v })}
              />
              <Picker
                kind="suppliers"
                label="Supplier"
                value={filters.supplierId}
                all
                onChange={(v) => change({ supplierId: v })}
              />
              <Filter
                label="Stock status"
                value={filters.stockStatus || ''}
                onChange={(v) => change({ stockStatus: v })}
                options={[
                  ['', 'All stock levels'],
                  ['low', 'Low stock'],
                  ['out', 'Out of stock'],
                  ['in-stock', 'In stock'],
                ]}
              />
            </>
          )}
          <Filter
            label="Sort records"
            value={
              (filters.sortBy || 'name') + ':' + (filters.sortOrder || 'asc')
            }
            onChange={(v) => {
              const [sortBy, sortOrder] = v.split(':');
              change({ sortBy, sortOrder });
            }}
            options={[
              ['name:asc', 'Name A–Z'],
              ['name:desc', 'Name Z–A'],
              ['createdAt:desc', 'Newest first'],
              ...(isProduct
                ? [
                    ['quantity:asc', 'Stock: lowest first'],
                    ['quantity:desc', 'Stock: highest first'],
                    ['costPrice:asc', 'Cost: lowest first'],
                  ]
                : []),
            ]}
          />
        </div>
        {query.isPending ? (
          <Loading />
        ) : query.error ? (
          <Problem error={query.error} retry={query.refetch} />
        ) : !query.data.data.length ? (
          <Empty />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {(isProduct
                    ? ['Product', 'Category', 'On hand', 'Cost price', 'Status']
                    : kind === 'suppliers'
                      ? ['Supplier', 'Contact', 'Phone', 'Products', 'Status']
                      : ['Category', 'Description', 'Products', 'Status']
                  ).map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                  {canWrite && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {query.data.data.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="cell-name">
                        {isProduct && (
                          <span className="product-icon">
                            <Package size={18} />
                          </span>
                        )}
                        <div>
                          {isProduct ? (
                            <Link to={'/products/' + row.id}>{row.name}</Link>
                          ) : kind === 'suppliers' ? (
                            <button
                              className="link"
                              onClick={() => set({ type: 'detail', row })}
                            >
                              {row.name}
                            </button>
                          ) : (
                            <strong>{row.name}</strong>
                          )}
                          {(row.sku || row.email) && (
                            <small>{row.sku || row.email}</small>
                          )}
                        </div>
                      </div>
                    </td>
                    {isProduct ? (
                      <>
                        <td>{row.category.name}</td>
                        <td>{row.quantity}</td>
                        <td>{formatCurrency(row.costPrice)}</td>
                        <td>
                          <StockBadge p={row} />
                        </td>
                      </>
                    ) : (
                      <>
                        {kind === 'suppliers' ? (
                          <>
                            <td>{row.contactPerson}</td>
                            <td>{row.phone}</td>
                          </>
                        ) : (
                          <td>{row.description}</td>
                        )}
                        <td>{row._count.products}</td>
                        <td>
                          <Badge tone={row.archivedAt ? 'neutral' : 'green'}>
                            {row.archivedAt ? 'Archived' : 'Active'}
                          </Badge>
                        </td>
                      </>
                    )}
                    {canWrite && (
                      <td>
                        <div className="actions">
                          <button
                            className="icon"
                            aria-label={'Edit ' + row.name}
                            disabled={!!row.archivedAt}
                            onClick={() => set({ type: 'edit', row })}
                          >
                            <Pencil />
                          </button>
                          <button
                            className="icon"
                            aria-label={'Archive ' + row.name}
                            title={
                              isProduct && row.quantity
                                ? 'Stock must be zero to archive'
                                : 'Archive'
                            }
                            disabled={
                              !!row.archivedAt ||
                              (isProduct && row.quantity !== 0)
                            }
                            onClick={() => set({ type: 'archive', row })}
                          >
                            <Archive />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager meta={meta} change={change} />
      </section>
      {dialog?.type === 'edit' && (
        <Editor kind={kind} row={dialog.row} close={() => set(null)} />
      )}
      {dialog?.type === 'archive' && (
        <ArchiveDialog kind={kind} row={dialog.row} close={() => set(null)} />
      )}
      {dialog?.type === 'detail' && (
        <Modal title={dialog.row.name} close={() => set(null)}>
          <Facts
            items={['contactPerson', 'email', 'phone', 'address'].map((k) => [
              labels[k],
              dialog.row[k],
            ])}
          />
        </Modal>
      )}
    </>
  );
}
export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function ProductDetail() {
  const { id } = useParams(),
    q = useDetail('products', id),
    m = useList('movements', { productId: id, pageSize: 5 }),
    { canWrite } = useAuth(),
    [dialog, set] = useState('');
  if (q.isPending) return <Loading />;
  if (q.error) return <Problem error={q.error} />;
  const p = q.data,
    write = canWrite && !p.archivedAt;
  return (
    <>
      <PageHead section={p.sku} title={p.name} description={p.description}>
        {write && (
          <>
            <Button variant="outline" onClick={() => set('edit')}>
              <Pencil size={16} />
              Edit
            </Button>
            <Button
              variant="outline"
              disabled={p.quantity !== 0}
              onClick={() => set('archive')}
            >
              Archive
            </Button>
          </>
        )}
      </PageHead>
      <section className="card padded">
        <div className="row">
          <h2>Product details</h2>
          <StockBadge p={p} />
        </div>
        <Facts
          items={[
            ['Category', p.category.name],
            ['Supplier', p.supplier.name],
            ['On hand', p.quantity],
            ['Reorder level', p.reorderLevel],
            ['Cost price', formatCurrency(p.costPrice)],
            ['Selling price', formatCurrency(p.sellingPrice)],
            ['Created', date(p.createdAt)],
            ['Updated', date(p.updatedAt)],
            ['Archive status', p.archivedAt ? 'Archived' : 'Active'],
          ]}
        />
        {write && (
          <div className="actions">
            {['in', 'out', 'adjust'].map((k, i) => (
              <Button asChild variant={i ? 'outline' : 'default'} key={k}>
                <Link to={'/stock/' + k + '?productId=' + id}>
                  {['Receive stock', 'Issue stock', 'Adjust stock'][i]}
                  <ArrowUpRight size={15} />
                </Link>
              </Button>
            ))}
          </div>
        )}
      </section>
      <h2 className="subhead">Recent movements</h2>
      <div className="card">
        <MovementTable query={m} />
      </div>
      {dialog === 'edit' && (
        <Editor kind="products" row={p} close={() => set('')} />
      )}
      {dialog === 'archive' && (
        <ArchiveDialog kind="products" row={p} close={() => set('')} />
      )}
    </>
  );
}
