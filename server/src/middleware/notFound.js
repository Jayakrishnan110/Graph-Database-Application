/** Terminates any request that matched no route, in the standard error shape. */
export function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `No API route matches ${req.method} ${req.originalUrl}.`
    }
  });
}
