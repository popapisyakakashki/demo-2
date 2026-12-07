const path = require("node:path");
const { Sequelize } = require("sequelize");
require("dotenv").config({ path: path.join(__dirname, ".env") });

for (const key of ["DB_NAME", "DB_USER", "DB_HOST"]) {
  if (!process.env[key]) {
    throw new Error(`Заполните ${key} в файле .env.`);
  }
}

module.exports = new Sequelize(process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASSWORD, {
  dialect: "postgres",
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  logging: false,
  define: { timestamps: false },
});
