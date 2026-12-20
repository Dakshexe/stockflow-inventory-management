import { useEffect, useId, useState, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Layers3,
  X,
  Search,
  PackageOpen,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { Button } from './ui/button.jsx';
import { useList, useDetail } from '../hooks/data.js';
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <Layers3 size={23} />
      </span>
      StockFlow
    </span>
  );
}
export function Warehouse() {
  return (
    <div className="warehouse" aria-hidden="true">
      <div className="floor" />
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className={'crate crate-' + i}>
          <i />
          <b />
          <em />
        </div>
      ))}
    </div>
  );
}
export function PageHead({ section, title, children, description }) {
  return (
    <div className="page-head">
      <div>
        {section && <div className="eyebrow">{section}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  );
}
export function Field({ label, error, children }) {
  const id = useId();
  return (
    <div className="field">
      <label>
        {label}
        {typeof children === 'function'
          ? children({
              id,
              'aria-invalid': !!error,
              'aria-describedby': error ? id + '-error' : undefined,
            })
          : children}
      </label>
      {error && (
        <small id={id + '-error'} role="alert">
          {error.message || error}
        </small>
      )}
    </div>
  );
}
export function Badge({ children, tone = 'neutral' }) {
  return <span className={'badge ' + tone}>{children}</span>;
}
export function StockBadge({ p }) {
  return p.archivedAt ? (
    <Badge>Archived</Badge>
  ) : p.quantity === 0 ? (
    <Badge tone="red">Out of stock</Badge>
  ) : p.quantity <= p.reorderLevel ? (
    <Badge tone="amber">Low stock</Badge>
  ) : (
    <Badge tone="green">In stock</Badge>
  );
}
export function Problem({ error, retry }) {
  return (
    <div className="problem" role="alert">
      <AlertCircle size={17} />
      <span>{error?.message || 'Could not load this data.'}</span>
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  );
}
export function Loading() {
  return (
    <div className="skeletons" role="status" aria-label="Loading">
      <i />
      <i />
      <i />
    </div>
  );
}
export function Empty({ label = 'No matching records' }) {
  return (
    <div className="empty">
      <PackageOpen />
      <strong>{label}</strong>
    </div>
  );
}
export function Modal({ title, close, children }) {
  const trigger = useRef(document.activeElement);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          onCloseAutoFocus={(e) => {
            if (trigger.current?.isConnected) {
              e.preventDefault();
              trigger.current.focus();
            }
          }}
          aria-describedby={undefined}
          className="modal"
        >
          <div className="modal-head">
            <Dialog.Title>{title}</Dialog.Title>
            <button className="icon" onClick={close} aria-label="Close">
              <X />
            </button>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function SearchBox({
  value = '',
  onChange,
  placeholder = 'Search records…',
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (value === text) return;
    const timer = setTimeout(() => onChange(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [value, text, onChange]);
  return (
    <label className="search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}
export function Pager({ meta, change }) {
  if (!meta) return null;
  const { page, pageSize, total, totalPages } = meta;
  return (
    <div className="pager">
      <span>
        {total
          ? (page - 1) * pageSize + 1 + '–' + Math.min(page * pageSize, total)
          : '0'}{' '}
        of {total}
      </span>
      <select
        aria-label="Rows per page"
        value={pageSize}
        onChange={(e) => change({ pageSize: e.target.value })}
      >
        {[10, 25, 50, 100].map((n) => (
          <option value={n} key={n}>
            {n} per page
          </option>
        ))}
      </select>
      <button
        className="icon"
        disabled={page <= 1}
        onClick={() => change({ page: page - 1 })}
        aria-label="Previous page"
      >
        <ChevronLeft />
      </button>
      <button
        className="icon"
        disabled={page >= totalPages}
        onClick={() => change({ page: page + 1 })}
        aria-label="Next page"
      >
        <ChevronRight />
      </button>
    </div>
  );
}
export function Picker({
  kind,
  label,
  value,
  onChange,
  initial,
  all = false,
  status = 'active',
}) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(''),
    [page, setPage] = useState(1),
    [chosen, setChosen] = useState(null);
  const selected = useDetail(
    kind,
    value && initial?.id !== value && chosen?.id !== value ? value : null,
  );
  return (
    <div className="picker">
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        {value
          ? chosen?.id === value
            ? chosen.name
            : initial?.name || selected.data?.name || label + ' selected'
          : label}
      </Button>
      {open && (
        <Modal
          title={'Select ' + label.toLowerCase()}
          close={() => setOpen(false)}
        >
          <SearchBox
            value={q}
            onChange={(s) => {
              setQ(s);
              setPage(1);
            }}
          />
          <PickerRows
            {...{ kind, q, page, status }}
            pick={(v) => {
              setChosen(v);
              onChange(v.id);
              setOpen(false);
            }}
            next={setPage}
          />
          {all && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setChosen(null);
                onChange('');
                setOpen(false);
              }}
            >
              Clear selection
            </Button>
          )}
        </Modal>
      )}
    </div>
  );
}
function PickerRows({ kind, q, page, pick, next, status }) {
  const list = useList(kind, {
    ...(q ? { q } : {}),
    page,
    pageSize: 10,
    status,
  });
  if (list.isPending) return <Loading />;
  if (list.error) return <Problem error={list.error} />;
  return (
    <>
      <div className="pick-list">
        {list.data.data.map((v) => (
          <button type="button" key={v.id} onClick={() => pick(v)}>
            {v.name}
            <small>{v.sku || v.email}</small>
          </button>
        ))}
        {!list.data.data.length && <Empty />}
      </div>
      <div className="actions">
        <Button
          type="button"
          variant="ghost"
          disabled={page <= 1}
          onClick={() => next(page - 1)}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={page >= list.data.meta.totalPages}
          onClick={() => next(page + 1)}
        >
          Next
        </Button>
      </div>
    </>
  );
}
export const date = (v) =>
  new Date(v).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
export function notify(text) {
  window.dispatchEvent(new CustomEvent('stockflow-toast', { detail: text }));
}
export function Toasts() {
  const [msg, set] = useState('');
  useEffect(() => {
    let timer;
    const show = (e) => {
      set(e.detail);
      clearTimeout(timer);
      timer = setTimeout(() => set(''), 4200);
    };
    window.addEventListener('stockflow-toast', show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('stockflow-toast', show);
    };
  }, []);
  return (
    <div role="status" className={msg ? 'toast' : ''}>
      {msg}
    </div>
  );
}
