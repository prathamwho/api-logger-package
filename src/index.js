'use strict';

const { reqResLogger } = require('./middleware/reqResLogger');
const { DEFAULTS, DEFAULT_OPTIONS } = require('./constants');

module.exports = {
  reqResLogger,
  DEFAULTS,
  DEFAULT_OPTIONS
};
