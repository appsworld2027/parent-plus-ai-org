FROM mcr.microsoft.com/playwright@sha256:2f05f8a734509a7b3f26a912639488ee08f58a7b292d14d62271bcff9038768f
WORKDIR /opt/iris
COPY fixtures/frontier/iris-runner/package.json fixtures/frontier/iris-runner/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY fixtures/frontier/iris-runner/runner.mjs ./
COPY fixtures/reminder-board/index.html /opt/iris/reminder-board.html
COPY fixtures/reminder-board/browser-runner.mjs /opt/iris/reminder-board-ui.mjs
COPY fixtures/reminder-board/isolated-entry.mjs /opt/iris/reminder-board-entry.mjs
USER 1000:1000
