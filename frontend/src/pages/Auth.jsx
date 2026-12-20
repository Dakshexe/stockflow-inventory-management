import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Eye, EyeOff, Box, LockKeyhole } from 'lucide-react';
import {
  Brand,
  Field,
  Problem,
  Warehouse,
  notify,
} from '../components/common.jsx';
import { Button } from '../components/ui/button.jsx';
import { useAuth } from '../context/session.jsx';
import { authApi } from '../api/auth.js';
export function AuthPage({ registering = false }) {
  const { login, user, loading } = useAuth(),
    nav = useNavigate();
  const [visible, show] = useState(false),
    [error, setError] = useState(null);
  const schema = z.object({
    email: z.email('Enter a valid email address.'),
    password: z
      .string()
      .min(
        registering ? 12 : 1,
        registering ? 'Use at least 12 characters.' : 'Enter your password.',
      )
      .refine(
        (v) => new TextEncoder().encode(v).length <= 72,
        'Use at most 72 bytes.',
      ),
    ...(registering
      ? { name: z.string().trim().min(1, 'Enter your name.').max(100) }
      : {}),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });
  if (user) return <Navigate to="/" replace />;
  async function submit(v) {
    setError(null);
    try {
      if (registering) {
        await authApi.register(v);
        notify('Account created. Sign in to continue.');
        nav('/login');
      } else await login(v);
    } catch (e) {
      setError(e);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div className="story-copy">
          <span className="kicker">
            <span className="line" /> INVENTORY OPERATIONS
          </span>
          <h1>
            Inventory,
            <br />
            in order.
          </h1>
          <p>
            One workspace for your catalog, suppliers and every stock movement.
          </p>
        </div>
        <Warehouse />
        <div className="story-foot">
          <Box size={18} /> StockFlow workspace
        </div>
      </section>
      <section className="auth-form">
        <div className="auth-inner">
          <div className="auth-symbol">
            <LockKeyhole />
          </div>
          <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {registering
              ? 'Register for read-only access to the workspace.'
              : 'Sign in to your inventory workspace.'}
          </p>
          <form noValidate onSubmit={handleSubmit(submit)}>
            {registering && (
              <Field label="Full name" error={errors.name}>
                {(a) => (
                  <input {...a} {...register('name')} autoComplete="name" />
                )}
              </Field>
            )}
            <Field label="Email address" error={errors.email}>
              {(a) => (
                <input
                  {...a}
                  {...register('email')}
                  type="email"
                  autoComplete="username"
                  placeholder="you@company.com"
                />
              )}
            </Field>
            <Field label="Password" error={errors.password}>
              {(a) => (
                <span className="password">
                  <input
                    {...a}
                    {...register('password')}
                    type={visible ? 'text' : 'password'}
                    autoComplete={
                      registering ? 'new-password' : 'current-password'
                    }
                    placeholder={
                      registering
                        ? 'At least 12 characters'
                        : 'Enter your password'
                    }
                  />
                  <button
                    type="button"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => show(!visible)}
                  >
                    {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              )}
            </Field>
            {error && <Problem error={error} />}
            <Button disabled={isSubmitting || loading}>
              {registering ? 'Create account' : 'Sign in'}
              <ArrowRight size={16} />
            </Button>
          </form>
          <p className="auth-switch">
            {registering ? 'Already registered?' : 'New to StockFlow?'}{' '}
            <Link to={registering ? '/login' : '/register'}>
              {registering ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
