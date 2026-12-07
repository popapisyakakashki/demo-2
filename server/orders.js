const express = require("express");
const db = require("./db");
const { Product, Order, User, statuses } = require("./models");
const { findProduct, productView } = require("./catalog");
const { HttpError, readId } = require("./http");

const router = express.Router();
const include = [{ model: Product, as: "product" }, { model: User, as: "user" }];

router.use(async (req, res, next) => {
  const raw = req.get("x-user-id");
  const id = /^\d+$/.test(raw || "") ? Number(raw) : 0;
  if (id < 1 || id > 2147483647 || !(req.user = await User.findByPk(id))) {
    throw new HttpError(401, "Укажите x-user-id существующего пользователя.");
  }
  next();
});

router.get("/", async (req, res) => {
  const where = req.user.role === "client" ? { userId: req.user.id } : {};
  const orders = await Order.findAll({ where, include, order: [["createdAt", "DESC"], ["id", "DESC"]] });
  res.json(orders.map((order) => {
    const data = order.toJSON();
    return { ...data, totalPrice: Number(data.totalPrice), product: { ...data.product, price: Number(data.product.price) } };
  }));
});

function result(order, product) {
  const data = order.toJSON();
  return { ...data, totalPrice: Number(data.totalPrice), product: { id: product.id, name: product.name, stock: product.stock } };
}

router.post("/", async (req, res) => {
  const productId = readId(req.body?.productId, "productId");
  const quantity = req.body?.quantity;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) {
    throw new HttpError(400, "Количество должно быть целым положительным числом.");
  }
  const saved = await db.transaction(async (transaction) => {
    const product = await Product.findByPk(productId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!product || product.stock < quantity) {
      throw new HttpError(400, product ? `Недостаточный остаток. Доступно: ${product.stock}.` : "Товар не найден.");
    }
    // Рассчитываем цену после получения блокировки, чтобы видеть уже оформленные заказы.
    const priced = productView(await findProduct(productId, transaction));
    const totalPrice = Math.round(priced.finalPrice * 100) * quantity / 100;
    const order = await Order.create({ userId: req.user.id, productId, quantity, totalPrice }, { transaction });
    await product.update({ stock: product.stock - quantity }, { transaction });
    return result(order, product);
  });
  res.status(201).json(saved);
});

async function lockedOrder(rawId, transaction) {
  const order = await Order.findByPk(readId(rawId), { transaction, lock: transaction.LOCK.UPDATE });
  if (!order) {
    throw new HttpError(404, "Заказ не найден.");
  }
  return order;
}

async function productForOrder(order, transaction, restore) {
  const product = await Product.findByPk(order.productId, { transaction, lock: transaction.LOCK.UPDATE });
  if (restore) {
    await product.update({ stock: product.stock + order.quantity }, { transaction });
  }
  return product;
}

router.patch("/:id", async (req, res) => {
  const status = req.body?.status;
  if (!statuses.includes(status)) {
    throw new HttpError(400, "Допустимые статусы: new, completed, cancelled.");
  }
  const saved = await db.transaction(async (transaction) => {
    const order = await lockedOrder(req.params.id, transaction);
    if (req.user.role === "client" && (order.userId !== req.user.id || status !== "cancelled")) {
      throw new HttpError(403, "Клиент может отменить только собственный заказ.");
    }
    if (order.status === "cancelled") {
      throw new HttpError(400, "Заказ уже отменён.");
    }
    const product = await productForOrder(order, transaction, status === "cancelled");
    await order.update({ status }, { transaction });
    return result(order, product);
  });
  res.json(saved);
});

router.delete("/:id", async (req, res) => {
  if (req.user.role !== "admin") {
    throw new HttpError(403, "Удалять заказы может только администратор.");
  }
  const deleted = await db.transaction(async (transaction) => {
    const order = await lockedOrder(req.params.id, transaction);
    const product = await productForOrder(order, transaction, order.status !== "cancelled");
    await order.destroy({ transaction });
    return { id: order.id, deleted: true, productId: product.id, stock: product.stock };
  });
  res.json(deleted);
});

module.exports = router;
