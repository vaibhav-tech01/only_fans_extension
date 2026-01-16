require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const extensionRoutes = require('./routes/extension');

if (!process.env.EXTENSION_JWT_SECRET) {
  throw new Error('EXTENSION_JWT_SECRET is required');
}

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(morgan('combined'));

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'of-extension-backend' });
});

app.use('/api/extension', extensionRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
