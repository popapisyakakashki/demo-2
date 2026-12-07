class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readId(input, label = "id") {
  const value = typeof input === "string" && /^\d+$/.test(input) ? Number(input) : input;
  if (!Number.isInteger(value) || value < 1 || value > 2147483647) {
    throw new HttpError(400, `Некорректное значение ${label}.`);
  }
  return value;
}

module.exports = { HttpError, readId };
