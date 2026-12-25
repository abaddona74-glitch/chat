# The backend, from the dist/ that deploy.mjs built.
ARG PACKAGES
FROM ${PACKAGES}
COPY prisma ./prisma
RUN node_modules/.bin/prisma generate --no-hints
COPY dist ./dist
RUN mkdir -p uploads updates && chown node:node . uploads updates
ENV NODE_ENV=production
USER node
CMD ["node", "dist/index.js"]
