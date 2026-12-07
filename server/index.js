const express = require("express");
const cors = require("cors");
const db = require("./db");
const { Category, User } = require("./models");
const { findProduct, listProducts, productView } = require("./catalog");
const { HttpError, readId } = require("./http");
const orders = require("./orders");

const app = express();
app.use(cors());
app.use(express.json());

app.post("/api/auth/login", async (req, res) => {
  const login = typeof req.body?.login === "string" ? req.body.login.trim() : "";
  const user = login && await User.findOne({ where: { login } });
  if (!user) {
    throw new HttpError(404, "Пользователь не найден.");
  }
  res.json(user);
});

app.get("/api/categories", async (req, res) => {
  res.json(await Category.findAll({ order: [["id", "ASC"]] }));
});

app.get("/api/products", async (req, res) => {
  const { search = "", categoryId, sort } = req.query;
  if (typeof search !== "string" || (sort !== undefined && !["price_asc", "price_desc"].includes(sort))) {
    throw new HttpError(400, "Проверьте параметры search и sort.");
  }
  res.json(await listProducts({ search: search.trim(), categoryId: categoryId === undefined ? null : readId(categoryId, "categoryId"), sort }));
});

app.get("/api/products/:id", async (req, res) => {
  const product = await findProduct(readId(req.params.id));
  if (!product) {
    throw new HttpError(404, "Товар не найден.");
  }
  res.json(productView(product));
});

app.use("/api/orders", orders);
app.use((req, res) => res.status(404).json({ error: "Маршрут не найден." }));
// Express 5 передаёт ошибки async-обработчиков сюда, в том числе ошибки транзакций.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  const status = err instanceof HttpError ? err.status : err.status === 400 ? 400 : 500;
  if (status === 500) {
    console.error(err.message);
  }
  const message = status === 500 ? "Ошибка сервера." : err.type === "entity.parse.failed" ? "Некорректный JSON." : err.message;
  res.status(status).json({ error: message });
});

async function start() {
  await db.authenticate();
  const port = Number(process.env.PORT || 3000);
  app.listen(port, "127.0.0.1", () => console.log(`API: http://127.0.0.1:${port}/api`));
}

start().catch((error) => {
  console.error("Ошибка соединения с PostgreSQL:", error.message);
  process.exitCode = 1;
});
