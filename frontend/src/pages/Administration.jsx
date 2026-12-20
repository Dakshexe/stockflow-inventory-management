import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/session.jsx';
import { useInsights, invalidate } from '../hooks/data.js';
import { useFilters } from '../hooks/filters.js';
import { editUser } from '../api/insights.js';
import {
  PageHead,
  SearchBox,
  Pager,
  Modal,
  Problem,
  date,
  notify,
} from '../components/common.jsx';
import { Button } from '../components/ui/button.jsx';
import { Results, Grid, Choose, Dates } from './InsightsCommon.jsx';
const roles = ['ADMIN', 'MANAGER', 'VIEWER'].map((v) => [v, v]);
const activeLabel = (v) => (v ? 'Active' : 'Inactive');

export default function Administration({ users = false }) {
  const { id } = useParams();
  const [filters, change] = useFilters();
  const path = users ? 'users' : 'audit-logs';
  const query = useInsights(path + (id ? '/' + id : ''), id ? {} : filters);
  return (
    <>
      <PageHead
        section="Administration"
        title={
          id
            ? users
              ? 'User details'
              : 'Audit event'
            : users
              ? 'User management'
              : 'Audit logs'
        }
        description={
          id
            ? undefined
            : users
              ? 'Manage access and account status.'
              : 'Inspect recorded changes and authentication events.'
        }
      />
      <section className="card">
        {!id && (
          <div className="toolbar">
            <SearchBox
              placeholder={
                users
                  ? 'Search name or email'
                  : 'Search actor, action or resource'
              }
              value={filters.q}
              onChange={(q) => change({ q })}
            />
            {users ? (
              <>
                <Choose
                  label="Role"
                  value={filters.role || ''}
                  onChange={(role) => change({ role })}
                  options={[['', 'All roles'], ...roles]}
                />
                <Choose
                  label="Account status"
                  value={filters.active || ''}
                  onChange={(active) => change({ active })}
                  options={[
                    ['', 'All accounts'],
                    ['true', 'Active'],
                    ['false', 'Inactive'],
                  ]}
                />
              </>
            ) : (
              <>
                <Dates filters={filters} change={change} />
                {[
                  ['action', 'Action'],
                  ['entityType', 'Resource type'],
                  ['entityId', 'Resource ID'],
                  ['actorId', 'Actor ID'],
                ].map(([k, label]) => (
                  <SearchBox
                    key={k}
                    placeholder={label}
                    value={filters[k]}
                    onChange={(v) => change({ [k]: v })}
                  />
                ))}
              </>
            )}
            <Choose
              label="Order"
              value={filters.sortOrder || (users ? 'asc' : 'desc')}
              onChange={(sortOrder) => change({ sortOrder })}
              options={
                users
                  ? [
                      ['asc', 'Name A–Z'],
                      ['desc', 'Name Z–A'],
                    ]
                  : [
                      ['desc', 'Newest first'],
                      ['asc', 'Oldest first'],
                    ]
              }
            />
          </div>
        )}
        <Results query={query}>
          {({ data, meta }) =>
            id ? (
              users ? (
                <UserDetail row={data} />
              ) : (
                <AuditDetail row={data} />
              )
            ) : (
              <>
                <Grid
                  rows={data}
                  columns={
                    users
                      ? [
                          [
                            'Name',
                            (r) => <Link to={'/users/' + r.id}>{r.name}</Link>,
                          ],
                          ['Email', 'email'],
                          ['Role', 'role'],
                          ['Status', (r) => activeLabel(r.active)],
                          ['Joined', (r) => date(r.createdAt)],
                        ]
                      : [
                          [
                            'Action',
                            (r) => (
                              <Link to={'/audit-logs/' + r.id}>{r.action}</Link>
                            ),
                          ],
                          ['Actor', (r) => r.actor?.name || 'Anonymous'],
                          ['Resource', 'entityType'],
                          ['Resource ID', 'entityId'],
                          ['Timestamp', (r) => date(r.createdAt)],
                        ]
                  }
                />
                <Pager meta={meta} change={change} />
              </>
            )
          }
        </Results>
      </section>
    </>
  );
}
function Facts({ rows }) {
  return (
    <dl className="insight-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
function AuditDetail({ row: r }) {
  return (
    <>
      <Facts
        rows={[
          ['Action', r.action],
          ['Actor', r.actor?.name || 'Anonymous'],
          ['Resource', r.entityType],
          ['Resource ID', r.entityId],
          ['Recorded', date(r.createdAt)],
          ...Object.entries(r.metadata).map(([k, v]) => [
            k,
            Array.isArray(v) ? v.join(', ') : String(v),
          ]),
        ]}
      />
      <Link className="back-link" to="/audit-logs">
        All audit logs
      </Link>
    </>
  );
}
function UserDetail({ row: r }) {
  const { user } = useAuth(),
    [field, setField] = useState(null),
    [role, setRole] = useState(r.role);
  const mutation = useMutation({
    mutationFn: () =>
      editUser(r.id, field, field === 'role' ? role : !r.active),
    onSuccess: async () => {
      await invalidate();
      setField(null);
      notify('Account updated');
    },
  });
  function begin(v) {
    mutation.reset();
    setRole(r.role);
    setField(v);
  }
  return (
    <>
      <Facts
        rows={[
          ['Name', r.name],
          ['Email', r.email],
          ['Role', r.role],
          ['Status', activeLabel(r.active)],
          ['Joined', date(r.createdAt)],
          ['Updated', date(r.updatedAt)],
        ]}
      />
      <div className="toolbar">
        {user.id !== r.id && (
          <>
            <Button onClick={() => begin('role')}>Change role</Button>
            <Button variant="outline" onClick={() => begin('active')}>
              {r.active ? 'Deactivate account' : 'Activate account'}
            </Button>
          </>
        )}
        <Link to="/users">All users</Link>
      </div>
      {field && (
        <Modal
          title={
            field === 'role'
              ? 'Change user role'
              : r.active
                ? 'Deactivate account'
                : 'Activate account'
          }
          close={() => {
            if (!mutation.isPending) setField(null);
          }}
        >
          <p>
            {r.name} · {r.email}
          </p>
          {field === 'role' && (
            <Choose
              label="New role"
              value={role}
              onChange={setRole}
              options={roles}
            />
          )}
          <p>
            Existing sessions will be revoked.{' '}
            {field === 'active' && r.active
              ? 'This user will lose access.'
              : 'The user must sign in again.'}
          </p>
          {mutation.error && <Problem error={mutation.error} />}
          <div className="actions">
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => setField(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={
                mutation.isPending || (field === 'role' && role === r.role)
              }
              onClick={() => mutation.mutate()}
            >
              Confirm change
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
