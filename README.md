# api-logger-package

A lightweight Express middleware that logs every HTTP **request/response** to disk as **NDJSON** (one JSON object per line). Built for microservices and debugging in dev/staging: consistent structure, correlation IDs, PII redaction, buffering, and safe file rotation.



## Features

* Logs every request automatically (no per-route code)
* NDJSON output: easy to grep, `jq`, ship, or index
* Latency, status, method, path, matched route pattern
* Correlation ID via `x-correlation-id` / `x-request-id` (or auto-generated)
* PII redaction for common keys (password, token, authorization, apiKey, etc.)
* Daily rotation and optional size-based rotation
* Buffered, asynchronous file writes with best-effort flush on shutdown
* Minimal overhead; safe handling for large/non-JSON bodies


## Installation

```bash
npm install api-logger-package
```


## Quick Start

> Place body parsers before the logger if you want request bodies captured.

**CommonJS**

```js
const express = require('express');
const { reqResLogger } = require('api-logger-package');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(reqResLogger({
  serviceName: 'UserService',
  logDir: './logs'
}));

app.get('/ping', (req, res) => res.json({ pong: true }));
app.listen(3000);
```

**ESM**

```js
import express from 'express';
import pkg from 'api-logger-package';      // CJS default import
const { reqResLogger } = pkg;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(reqResLogger());
app.listen(3000);
```

Logs will appear in `./logs/req-res-YYYY-MM-DD.ndjson`.


## Log Format

Each request is logged as a multi-line, indented block of text.


### Example Log Entry

**`[2025-10-23T10:30:45.223Z]`** `POST /api/v1/login` → **200** _(52ms)_

- **Service:** UserService
- **CorrelationID:** `a3f0b3f0-2d82-4b8e-9e1c-7d0f0a2f3e20`
- **Client IP:** `203.0.113.2`
- **User Agent:** `Mozilla/5.0`

#### Request Headers
```json
{
  "content-type": "application/json",
  "authorization": "Bearer ***"
}
```

#### Request Body
```json
{
  "email": "user@mail.com",
  "password": "***"
}
```

#### Response Headers
```json
{
  "content-type": "application/json; charset=utf-8"
}
```


## How It Works

* **One middleware**: install once near the top of your stack (after parsers).
* **Request capture**: method, URL, select headers/body, start time, IP, user agent.
* **Response capture**: on `finish`, compute duration, status, route pattern, optional headers/body.
* **Redaction**: sensitive keys are masked recursively before writing.
* **Write**: append a single NDJSON line to the active file; rotate daily and optionally by size.
* **Buffering**: in-memory line buffer flushes on count/interval and on process exit signals.


## License

MIT.

## Author

Pratham Raj