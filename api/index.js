'use strict';

const { createRequestHandler } = require('../server');

let cachedHandler = null;

module.exports = async (req, res) => {
  if (!cachedHandler) {
    const { handler } = createRequestHandler();
    cachedHandler = handler;
  }
  return cachedHandler(req, res);
};
