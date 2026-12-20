import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';

requireLocalDatabase(databaseUrl());
if (process.env.NODE_ENV !== 'development')
  throw new Error('db:setup requires development mode.');
