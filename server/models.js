const { DataTypes } = require("sequelize");
const db = require("./db");

const roles = ["client", "manager", "admin"];
const statuses = ["new", "completed", "cancelled"];
const integerId = () => ({ type: DataTypes.INTEGER, primaryKey: true });
const text = () => ({ type: DataTypes.STRING, allowNull: false });
const money = () => ({ type: DataTypes.DECIMAL(14, 2), allowNull: false, validate: { min: 0 } });

const Category = db.define("Category", {
  id: integerId(),
  name: { ...text(), unique: true },
}, { tableName: "categories" });

const User = db.define("User", {
  id: integerId(),
  login: { ...text(), unique: true },
  fullName: text(),
  role: { type: DataTypes.ENUM(...roles), allowNull: false },
}, { tableName: "users" });

const Product = db.define("Product", {
  id: integerId(),
  name: text(),
  description: { type: DataTypes.TEXT, allowNull: false },
  price: money(),
  stock: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0 } },
  image: { type: DataTypes.STRING, allowNull: true },
  brand: text(),
  composition: text(),
  sizes: { type: DataTypes.ARRAY(DataTypes.STRING), allowNull: false },
}, { tableName: "products" });

const Order = db.define("Order", {
  id: { ...integerId(), autoIncrement: true },
  quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
  totalPrice: money(),
  status: { type: DataTypes.ENUM(...statuses), allowNull: false, defaultValue: "new" },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  tableName: "orders",
  indexes: [{ fields: ["productId", "createdAt"] }, { fields: ["userId"] }],
});

function link(parent, child, foreignKey, singular, plural) {
  const key = { name: foreignKey, allowNull: false };
  parent.hasMany(child, { as: plural, foreignKey: key, onDelete: "RESTRICT" });
  child.belongsTo(parent, { as: singular, foreignKey: key, onDelete: "RESTRICT" });
}

link(Category, Product, "categoryId", "category", "products");
link(User, Order, "userId", "user", "orders");
link(Product, Order, "productId", "product", "orders");

module.exports = { Category, User, Product, Order, statuses };
