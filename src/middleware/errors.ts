import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).send({ message: "Not found" });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  // HttpError and body-parser errors carry their own 4xx status; anything else is the database.
  const status: number = error.status || 503;
  if (status >= 500) console.error(error);
  res.status(status).send({
    message: status >= 500 ? "The database is not reachable right now" : error.message,
  });
};
