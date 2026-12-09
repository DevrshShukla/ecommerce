// Common setup used by local Node server and Vercel serverless handler
require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

module.exports = function createApp(folder, dbName) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(folder, 'public')));
  app.use(express.static(path.join(__dirname, 'public')));

  let cached = global.__mongooseConn;
  if (!cached) {
    cached = global.__mongooseConn = { conn: null, promise: null, seeded: false };
  }

  let onReady = null;

  const ensureConnected = async () => {
    if (!process.env.MONGO_URL) {
      throw new Error('MONGO_URL environment variable is not set');
    }
    if (mongoose.connection.readyState !== 1) {
      if (!cached.promise) {
        cached.promise = mongoose
          .connect(process.env.MONGO_URL, {
            dbName,
            serverSelectionTimeoutMS: 10000
          })
          .then((m) => m)
          .catch((err) => {
            cached.promise = null;
            throw err;
          });
      }
      cached.conn = await cached.promise;
    }
    if (onReady && !cached.seeded) {
      await onReady();
      cached.seeded = true;
    }
    return cached.conn;
  };

  // Ensure DB is connected before any API route runs (required for serverless cold starts)
  app.use('/api', async (req, res, next) => {
    try {
      await ensureConnected();
      next();
    } catch (err) {
      next(err);
    }
  });

  // wrap() sends async errors to the JSON error handler below
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  const finish = (readyFn) => {
    onReady = readyFn || null;
    app.use((err, req, res, next) => {
      res.status(err.status || 400).json({ error: err.message });
    });
    return app;
  };

  const start = async (readyFn) => {
    finish(readyFn);
    await ensureConnected();
    const port = Number(process.env.PORT) || 3000;
    app.listen(port, () => console.log(`Open http://localhost:${port}`));
  };

  return { app, mongoose, start, finish, wrap };
};
