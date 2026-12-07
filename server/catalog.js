const { Op, literal } = require("sequelize");
const { Product, Category } = require("./models");

// Один и тот же предикат используется для витрины и фактической цены заказа.
// Обе границы заданы PostgreSQL в рамках одного времени транзакции.
const hasRecentOrder = literal(`EXISTS (
  SELECT 1 FROM orders AS recent
  WHERE recent."productId" = "Product"."id"
    AND recent."status" <> 'cancelled'
    AND recent."createdAt" BETWEEN CURRENT_TIMESTAMP - INTERVAL '1 month' AND CURRENT_TIMESTAMP
)`);

function productView(row) {
  const { hasRecent, ...product } = row.toJSON();
  const price = Number(product.price);
  const discountPercent = hasRecent ? 0 : 25;
  const cents = Math.round(price * 100);
  const finalPrice = Math.round(cents * (100 - discountPercent) / 100) / 100;
  return { ...product, price, discountPercent, finalPrice };
}

function productQuery() {
  return { attributes: { include: [[hasRecentOrder, "hasRecent"]] } };
}

function findProduct(id, transaction, lock) {
  return Product.findByPk(id, { ...productQuery(), transaction, lock,
    include: lock ? [] : [{ model: Category, as: "category" }],
  });
}

async function listProducts({ search, categoryId, sort }) {
  const where = {};
  if (categoryId) {
    where.categoryId = categoryId;
  }
  if (search) {
    const pattern = "%" + search.replace(/[\\%_]/g, "\\$&") + "%";
    where[Op.or] = [{ name: { [Op.iLike]: pattern } }, { description: { [Op.iLike]: pattern } }];
  }
  const order = sort ? [["price", sort === "price_asc" ? "ASC" : "DESC"], ["id", "ASC"]] : [["id", "ASC"]];
  const rows = await Product.findAll({ ...productQuery(), where, order, include: [{ model: Category, as: "category" }] });
  return rows.map(productView);
}

module.exports = { findProduct, listProducts, productView };
