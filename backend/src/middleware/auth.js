const jwt = require('jsonwebtoken');

function authenticateExtension(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, process.env.EXTENSION_JWT_SECRET);

    if (!decoded || decoded.type !== 'extension' || !decoded.userId) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    req.user = { id: decoded.userId };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

module.exports = { authenticateExtension };
